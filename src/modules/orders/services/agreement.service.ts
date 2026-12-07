import { createHash } from "node:crypto";
import type { OrderCheque, OrderPayment, Prisma } from "@prisma/client";
import { badRequest, conflict } from "@core/errors";
import { matchInvoiceAllocations } from "../lib/invoiceAllocations";
import type { AgreementCheque, AgreementReceipt } from "../schemas/order.schema";
import type { PlanRow } from "../types/order.types";

export function agreementReceiptVersion(payments: OrderPayment[], cheques: OrderCheque[]) {
  const entries = [
    ...payments.filter((row) => !row.void).map(({ id, amount, date, note, kind, planIndex }) => [id, amount, date, note, kind, planIndex]),
    ...cheques.map(({ id, updatedAt }) => [id, updatedAt.toString()]),
  ].sort(([a], [b]) => String(a).localeCompare(String(b)));
  return createHash("sha256").update(JSON.stringify(entries)).digest("hex");
}

export async function saveAgreementReceipts(
  tx: Prisma.TransactionClient, orderId: string, terms: PlanRow[], receipts: AgreementReceipt[],
  actorId: string, now: number, bank: string, account: string, expectedVersion: string,
) {
  const [payments, cheques] = await Promise.all([
    tx.orderPayment.findMany({ where: { orderId, void: false } }),
    tx.orderCheque.findMany({ where: { orderId } }),
  ]);
  if (agreementReceiptVersion(payments, cheques) !== expectedVersion) {
    throw conflict("دریافت‌های سفارش تغییر کرده‌اند. پرونده را دوباره باز کنید.");
  }
  const prepared = receipts.map((row, index) => ({ ...row, id: String(index), due: row.date }));
  const allocations = matchInvoiceAllocations(terms, prepared).payments;
  const indices = new Map(allocations.flatMap((rows, index) => rows.map((row) => [row.id, index] as const)));
  const usedPayments = new Set<string>();
  const usedCheques = new Set<string>();
  const creditReceipts: { amount: number; due: string; planIndex?: number }[] = [];
  const chequeDetails: Record<string, AgreementCheque> = {};
  const identifiers = receipts.flatMap((row) => row.kind === "cheque" && row.cheque.sayad.length === 16 ? [row.cheque.sayad] : []);
  if (new Set(identifiers).size !== identifiers.length) throw badRequest("این شناسه روی برگ دیگری ثبت شده است.");
  if (identifiers.length) {
    const [used, outgoing, recorded] = await Promise.all([
      tx.orderCheque.findFirst({ where: { orderId: { not: orderId }, sayad: { in: identifiers } } }),
      tx.buyCheque.findFirst({ where: { sayad: { in: identifiers } } }),
      tx.accountingCheque.findMany({ where: { sayad: { in: identifiers } }, select: { sayad: true } }),
    ]);
    if (used || outgoing || recorded.some((row) => !cheques.some((cheque) => cheque.sayad === row.sayad))) {
      throw conflict("این شناسه روی برگ دیگری ثبت شده است.");
    }
  }

  for (const [index, row] of receipts.entries()) {
    const planIndex = indices.get(String(index)) ?? null;
    if (row.kind === "credit") {
      creditReceipts.push({ amount: row.amount, due: row.date, ...(planIndex === null ? {} : { planIndex }) });
    } else if (row.kind === "cash") {
      const current = payments.find((payment) => payment.id === row.id);
      if (row.id && (!current || usedPayments.has(row.id))) throw conflict("واریزهای سفارش تغییر کرده‌اند. پرونده را دوباره باز کنید.");
      const data = { planIndex, amount: row.amount, date: row.date, note: row.ref };
      if (current) {
        usedPayments.add(current.id);
        await tx.orderPayment.update({ where: { id: current.id }, data });
      } else {
        await tx.orderPayment.create({ data: { ...data, orderId, kind: "cash", bank, account, byUserId: actorId, createdAt: now } });
      }
    } else {
      const current = cheques.find((cheque) => cheque.id === row.id);
      if (row.id && (!current || usedCheques.has(row.id))) throw conflict("چک‌های سفارش تغییر کرده‌اند. پرونده را دوباره باز کنید.");
      const { sayad, bank, owner } = row.cheque;
      const data = { planIndex, amount: row.amount, due: row.date, sayad, bank, owner, updatedAt: now };
      if (current && current.status !== "hand" && (current.amount !== row.amount || current.due !== row.date
        || current.sayad !== sayad || current.bank !== bank || current.owner !== owner)) {
        throw conflict("چکی که وضعیت بانکی دارد قابل تغییر نیست.");
      }
      if (current) usedCheques.add(current.id);
      const cheque = current
        ? await tx.orderCheque.update({ where: { id: current.id }, data })
        : await tx.orderCheque.create({ data: { ...data, orderId, status: "hand", createdAt: now } });
      chequeDetails[cheque.id] = row.cheque;
    }
  }

  const removedCheques = cheques.filter((row) => !usedCheques.has(row.id));
  if (removedCheques.some((row) => row.status !== "hand")) throw conflict("چکی که وضعیت بانکی دارد قابل حذف نیست.");
  if (removedCheques.length) await tx.orderCheque.deleteMany({ where: { id: { in: removedCheques.map((row) => row.id) }, orderId } });
  const removedPayments = payments.filter((row) => !usedPayments.has(row.id));
  if (removedPayments.length) await tx.orderPayment.updateMany({ where: { id: { in: removedPayments.map((row) => row.id) }, orderId }, data: { void: true } });
  return { creditReceipts, chequeDetails };
}
