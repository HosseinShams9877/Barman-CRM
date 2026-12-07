import { toFaDigits } from "@core/formatting";
import { invoiceAmount } from "./invoiceDisplay";
import type { PlanRow } from "../types/order.types";

type Amount = Pick<PlanRow, "kind" | "amount">;

export function agreementTotals(rows: readonly Amount[]) {
  const totals = { cash: 0, cheque: 0, credit: 0, checkCount: 0 };
  for (const row of rows) {
    totals[row.kind] += row.amount;
    if (row.kind === "cheque") totals.checkCount++;
  }
  return totals;
}

export function agreementDifferences(terms: readonly Amount[], receipts: readonly Amount[], total: number) {
  const planned = agreementTotals(terms);
  const actual = agreementTotals(receipts);
  const remaining = total - actual.cash - actual.cheque - actual.credit;
  const differences: string[] = [];
  if (planned.cash !== actual.cash) {
    differences.push(`قرار بود ${invoiceAmount(planned.cash)} تومان نقد واریز شود؛ ${invoiceAmount(actual.cash)} تومان ثبت شده`);
  }
  if (planned.checkCount !== actual.checkCount) {
    differences.push(`قرار بود ${toFaDigits(planned.checkCount)} فقره چک بگیریم؛ ${toFaDigits(actual.checkCount)} فقره ثبت شده`);
  }
  if (planned.cheque !== actual.cheque) {
    differences.push(`جمع چک‌ها قرار بود ${invoiceAmount(planned.cheque)} باشد؛ ${invoiceAmount(actual.cheque)} ثبت شده`);
  }
  if (remaining !== 0) {
    differences.push(remaining > 0 ? `${invoiceAmount(remaining)} تومان هنوز تکلیفش معلوم نیست`
      : `دریافت‌ها ${invoiceAmount(-remaining)} تومان بیشتر از جمع کل است`);
  }
  return { ...actual, remaining, differences };
}
