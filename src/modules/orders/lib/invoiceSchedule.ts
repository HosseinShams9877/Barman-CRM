import { diffDays, instantToJalali, instantToJalaliIso, parseJalali } from "@core/calendar";
import { toFaDigits } from "@core/formatting";
import { PAYMENT_PRESETS } from "../constants";
import { generatePlan, presetToParams } from "../services/planGenerator";
import type { OrderDetail, PlanRow } from "../types/order.types";
import { matchInvoiceAllocations } from "./invoiceAllocations";

type Receipt = Pick<PlanRow, "kind" | "amount" | "due"> & {
  id: string;
  planIndex?: number;
  received: boolean;
  paidAt: string | null;
};

/** Apply the issued terms to real receipts, preserving multiple payments for one term. */
export function invoiceSchedule(order: Pick<OrderDetail,
  "invoicePlan" | "quotePlan" | "preset" | "planBuilder" | "issuedAt" | "createdAt" | "confirmedAt" | "calc" | "payments" | "cheques" | "agreedCreditReceipts"
>, now: number) {
  const preset = PAYMENT_PRESETS.find((entry) => entry.key === order.preset);
  const params = preset ? presetToParams(preset) : order.planBuilder;
  const issueDate = order.issuedAt || order.createdAt;
  const recordedTerms = order.invoicePlan ?? order.quotePlan;
  const terms = recordedTerms ?? (params ? generatePlan(params, order.calc.total, issueDate).rows : []);
  const receipts: Receipt[] = [
    ...order.payments.filter((row) => !row.void && row.amount > 0).map((row): Receipt => ({
      id: `payment-${row.id}`, planIndex: row.planIndex, kind: "cash", amount: row.amount,
      due: null, received: true, paidAt: row.date,
    })),
    ...order.cheques.filter((row) => row.amount > 0).map((row): Receipt => ({
      id: `cheque-${row.id}`, planIndex: row.planIndex, kind: "cheque", amount: row.amount, due: row.due,
      received: row.status === "clear", paidAt: row.clearedAt ? instantToJalaliIso(row.clearedAt) : null,
    })),
    ...(order.agreedCreditReceipts ?? []).map((row, index): Receipt => ({
      ...row, id: `credit-${index}`, kind: "credit", received: false, paidAt: null,
    })),
  ];
  const { payments, unlinked } = matchInvoiceAllocations(terms, receipts);
  const planned = terms.map((term, index) => {
    const immediate = term.kind === "cash" && (!term.due || (!recordedTerms && index === 0 && term.due === instantToJalaliIso(issueDate)));
    return { ...term, id: `plan-${index}`, due: immediate ? order.confirmedAt ? instantToJalaliIso(order.confirmedAt) : null : term.due,
      planned: true, receipts: payments[index] ?? [] };
  });
  const rows = [...planned, ...unlinked.map((receipt) => ({ ...receipt, planned: false, receipts: [receipt] }))];
  const today = instantToJalali(now);
  return rows.filter((row) => row.amount > 0).map(({ receipts, ...row }) => {
    const received = receipts.filter((receipt) => receipt.received);
    const total = received.reduce((sum, receipt) => sum + receipt.amount, 0);
    const complete = total >= row.amount;
    const dated = received.flatMap((receipt) => {
      const date = parseJalali(receipt.paidAt);
      return date && receipt.paidAt ? [{ amount: receipt.amount, date, label: receipt.paidAt }] : [];
    }).sort((a, b) => diffDays(b.date, a.date));
    let accumulated = 0;
    const cleared = complete ? dated.find((receipt) => (accumulated += receipt.amount) >= row.amount) : undefined;
    const due = parseJalali(row.due);
    const late = due && (!complete || cleared) ? Math.max(0, diffDays(due, cleared?.date ?? today)) : 0;
    let status = "معوق نیست";
    if (complete) {
      status = late ? `با ${toFaDigits(late)} روز تأخیر وصول شد` : due && cleared ? "به‌موقع وصول شد" : "وصول‌شده";
    } else if (late) {
      status = `${toFaDigits(late)} روز معوق${total ? " · پرداخت بخشی" : ""}`;
    } else if (total) {
      status = "پرداخت بخشی";
    }
    return { ...row, paidAt: cleared?.label ?? null, late, status };
  });
}
