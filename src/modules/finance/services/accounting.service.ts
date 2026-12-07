import { Prisma } from "@prisma/client";
import { instantToJalaliIso } from "@core/calendar";
import { prisma } from "@core/database/client";
import { conflict, notFound } from "@core/errors";
import { readInvoicePlan, readIssuedInvoice } from "@modules/orders/schemas/issued-invoice.schema";
import { readAgreementReceipts } from "@modules/orders/schemas/order.schema";
import { matchInvoiceAllocations } from "@modules/orders/lib/invoiceAllocations";
import { purchasePlanSchema } from "@modules/purchasing/schemas/buy.schema";
import type { AccountingChequeCommand } from "../schemas/accounting.schema";
import type { AccountingChequeDetails, AccountingDirection, AccountingMethod, AccountingReceipt, AccountingRow } from "../types/accounting.types";
import { listPayroll } from "./payroll.service";

type Term = { kind: AccountingMethod; amount: number; due: string | null };
type Document = {
  id: string;
  party: string;
  created: string;
  terms: Term[];
  receipts: AccountingReceipt[];
};

const dateLabel = (at: bigint | number | null | undefined) => at ? instantToJalaliIso(Number(at)) : null;
const asDay = (value: unknown): string | null => {
  if (typeof value !== "object" || !value || !("t" in value) || typeof value.t !== "number") return null;
  return dateLabel(value.t);
};

function emptyDetails(receipt: AccountingReceipt | undefined): AccountingChequeDetails {
  return {
    sayad: receipt?.sayad ?? "", bank: receipt?.bank ?? "", serial: receipt?.serial ?? "", issuer: receipt?.issuer ?? "",
    beneficiary: receipt?.beneficiary ?? "", handAt: null, note: "", updatedAt: null, updatedBy: null, registeredAt: null, revision: 0,
  };
}

function obligations(document: Document, direction: AccountingDirection): AccountingRow[] {
  const planned = document.terms.length > 0;
  const terms = planned ? document.terms : document.receipts.filter((receipt) => receipt.kind === "cheque" || receipt.kind === "credit");
  const allocated = planned ? matchInvoiceAllocations(terms, document.receipts).payments : [];
  let chequeIndex = 0;
  const chequeCount = terms.filter((row) => row.kind === "cheque").length;
  return terms.map((entry, index) => {
    const transactions = "id" in entry
      ? [entry as AccountingReceipt]
      : allocated[index] ?? [];
    const paid = transactions.filter((receipt) => receipt.settled).reduce((sum, receipt) => sum + receipt.amount, 0);
    const cheque = entry.kind === "cheque";
    return {
      key: `${direction}:${document.id}:${"id" in entry ? "receipt:" + entry.id : "entry:" + index}`,
      documentId: document.id, party: document.party, kind: entry.kind, amount: entry.amount,
      due: entry.due ?? (entry.kind === "cash" ? document.created : null), paid,
      remaining: Math.max(0, entry.amount - paid), transactions,
      chequeIndex: cheque ? ++chequeIndex : 0, chequeCount,
      details: cheque ? emptyDetails(transactions.find((row) => row.kind === "cheque")) : null,
    };
  }).filter((row) => row.amount > 0);
}

async function incoming(db: Prisma.TransactionClient, ownerId?: string): Promise<Document[]> {
  const orders = await db.order.findMany({
    where: { ownerId, status: { not: "cancelled" }, OR: [{ stage: { gte: 6 } }, { agreed: { not: Prisma.DbNull } }] },
    include: { account: { select: { name: true } }, payments: true, cheques: true },
  });
  return orders.filter((order) => order.stage >= 6 || asDay(order.agreed)).map((order) => {
    const issued = readIssuedInvoice(order.issuedInvoice);
    const agreement = readAgreementReceipts(order.agreed);
    return {
      id: order.id,
      party: issued?.accountName ?? order.account?.name ?? "—",
      created: asDay(order.agreed) ?? dateLabel(order.createdAt) ?? "",
      terms: issued?.plan ?? readInvoicePlan(order.issuedInvoice) ?? [],
      receipts: [
        ...order.payments.filter((payment) => !payment.void).map((payment): AccountingReceipt => ({
          id: payment.id, planIndex: payment.planIndex, kind: payment.kind === "card" ? "card" : "cash", amount: payment.amount,
          date: payment.date, due: null, settled: true,
        })),
        ...order.cheques.map((cheque): AccountingReceipt => ({
          id: cheque.id, planIndex: cheque.planIndex, kind: "cheque", amount: cheque.amount, date: dateLabel(cheque.createdAt), due: cheque.due,
          settled: cheque.status === "clear", clearanceDate: dateLabel(cheque.clearedAt),
          sayad: cheque.sayad, bank: cheque.bank, issuer: cheque.owner,
          serial: agreement?.chequeDetails[cheque.id]?.serial, beneficiary: agreement?.chequeDetails[cheque.id]?.payee,
        })),
        ...(agreement?.creditReceipts ?? []).map((receipt, index): AccountingReceipt => ({
          ...receipt, id: `credit-${index}`, kind: "credit", date: null, settled: false,
        })),
      ],
    };
  });
}

export async function listOpenReceivableObligations(ownerId?: string, db: Prisma.TransactionClient = prisma) {
  const documents = await incoming(db, ownerId);
  return documents.flatMap((document) => obligations(document, "rec")).filter((row) =>
    row.remaining > 0 && (row.kind === "cash" || row.kind === "credit" || row.kind === "cheque"));
}

async function outgoing(db: Prisma.TransactionClient): Promise<Document[]> {
  const buys = await db.buy.findMany({
    where: { status: { in: ["fin", "recv"] } },
    include: { supplier: { select: { name: true } }, payments: true, cheques: true },
  });
  return buys.map((buy) => ({
    id: buy.id,
    party: buy.supplier?.name ?? "—",
    created: dateLabel(buy.createdAt) ?? "",
    terms: purchasePlanSchema.safeParse(buy.paymentPlan).data ?? [],
    receipts: [
      ...buy.payments.filter((payment) => !payment.void && payment.amount > 0).map((payment): AccountingReceipt => ({
        id: payment.id, planIndex: payment.planIndex, kind: payment.kind === "transfer" ? "transfer" : "cash", amount: payment.amount,
        date: payment.date, due: null, settled: true,
      })),
      ...buy.cheques.map((cheque): AccountingReceipt => ({
        id: cheque.id, planIndex: cheque.planIndex, kind: "cheque", amount: cheque.amount, date: dateLabel(cheque.createdAt), due: cheque.due,
        settled: cheque.status === "paid", clearanceDate: dateLabel(cheque.paidAt), sayad: cheque.sayad, bank: cheque.bank,
      })),
    ],
  }));
}

export async function listAccounting(direction: AccountingDirection, db: Prisma.TransactionClient = prisma): Promise<AccountingRow[]> {
  const documents = await (direction === "rec" ? incoming(db) : outgoing(db));
  const rows = documents.flatMap((document) => obligations(document, direction));
  const keys = rows.filter((row) => row.kind === "cheque").map((row) => row.key);
  const stored = keys.length ? await db.accountingCheque.findMany({ where: { key: { in: keys } } }) : [];
  const byKey = new Map(stored.map((row) => [row.key, row]));
  return rows.map((row) => {
    const record = byKey.get(row.key);
    if (!record) return row;
    return { ...row, details: {
      sayad: record.sayad, bank: record.bank, serial: record.serial, issuer: record.issuer, beneficiary: record.beneficiary,
      handAt: record.handAt, note: record.note, updatedAt: Number(record.updatedAt), updatedBy: record.updatedBy,
      registeredAt: record.registeredAt ? Number(record.registeredAt) : null, revision: record.revision,
    } };
  });
}

export async function readAccounting(direction: AccountingDirection) {
  const rows = await listAccounting(direction);
  if (direction === "pay") {
    const payroll = await listPayroll();
    for (const row of payroll.items) {
      rows.push({
        key: "payroll:" + row.id, documentId: row.id, party: row.staffName, kind: "payroll", amount: row.net,
        due: row.end, paid: row.paid, remaining: row.remaining, available: row.available,
        transactions: [], chequeIndex: 0, chequeCount: 0, details: null,
      });
    }
  }
  return { rows, today: instantToJalaliIso(Date.now()) };
}

export async function updateAccountingCheque(command: AccountingChequeCommand, actor: string) {
  const stale = () => conflict("این چک تغییر کرده است. آن را دوباره باز کنید.");
  try {
    await prisma.$transaction(async (db) => {
      const row = (await listAccounting(command.direction, db)).find((entry) => entry.key === command.key && entry.details);
      if (!row?.details) throw notFound("چک مورد نظر پیدا نشد.");
      if (row.details.revision !== command.revision || row.amount !== command.amount || row.due !== command.due || row.details.registeredAt) throw stale();

      const updatedAt = BigInt(Date.now());
      if (command.action === "register") {
        if (!row.details.revision) throw conflict("وضعیت چک تغییر کرده است. دوباره آن را باز کنید.");
        const result = await db.accountingCheque.updateMany({
          where: { key: command.key, revision: command.revision, registeredAt: null },
          data: { registeredAt: updatedAt, registeredBy: actor, revision: { increment: 1 } },
        });
        if (result.count !== 1) throw stale();
        return;
      }

      const linked = row.transactions.find((entry) => entry.kind === "cheque");
      const sayad = command.details.sayad;
      const [receipt, purchase] = await Promise.all([
        db.orderCheque.findFirst({ where: { sayad, ...(command.direction === "rec" && linked ? { id: { not: linked.id } } : {}) }, select: { id: true } }),
        db.buyCheque.findFirst({ where: { sayad, ...(command.direction === "pay" && linked ? { id: { not: linked.id } } : {}) }, select: { id: true } }),
      ]);
      if (receipt || purchase) throw conflict("این شناسه روی برگ دیگری ثبت شده است.");
      const data = { ...command.details, updatedAt, updatedBy: actor };
      if (command.revision) {
        const result = await db.accountingCheque.updateMany({
          where: { key: command.key, revision: command.revision, registeredAt: null },
          data: { ...data, revision: { increment: 1 } },
        });
        if (result.count !== 1) throw stale();
      } else await db.accountingCheque.create({ data: { key: command.key, ...data } });

      if (linked && command.direction === "rec") await db.orderCheque.update({
        where: { id: linked.id }, data: { sayad, bank: data.bank, owner: data.issuer, updatedAt },
      });
      if (linked && command.direction === "pay") await db.buyCheque.update({
        where: { id: linked.id }, data: { sayad, bank: data.bank },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = command.action === "save" ? await prisma.accountingCheque.findUnique({ where: { sayad: command.details.sayad } }) : null;
      if (existing && existing.key !== command.key) throw conflict("این شناسه روی برگ دیگری ثبت شده است.");
      throw stale();
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw stale();
    throw error;
  }
}
