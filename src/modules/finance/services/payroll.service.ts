import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { instantToJalaliIso } from "@core/calendar";
import { badRequest, conflict, notFound } from "@core/errors";
import { payrollBenefitsSchema, type PayrollCommand } from "../schemas/payroll.schema";
import type { PayrollRow } from "../types/payroll.types";

const include = { payments: { orderBy: { date: "asc" } }, corrections: { orderBy: { at: "desc" } } } as const;
type RecordWithHistory = Prisma.PayrollRecordGetPayload<{ include: typeof include }>;
type SalaryDraft = Extract<PayrollCommand, { action: "create" | "correct" }>;

function totals(record: RecordWithHistory) {
  let committed = 0n, paid = 0n;
  for (const payment of record.payments) {
    committed += payment.amount;
    if (payment.method !== "cheque" || payment.clearedOn !== null) paid += payment.amount;
  }
  return { committed, paid };
}

function toRow(row: RecordWithHistory): PayrollRow {
  const { committed, paid } = totals(row);
  const parsed = payrollBenefitsSchema.safeParse(row.benefits);
  return {
    ...row, mode: row.mode as PayrollRow["mode"], rate: row.rate === null ? null : Number(row.rate),
    base: Number(row.base), benefits: parsed.success ? parsed.data : [], deduction: Number(row.deduction), net: Number(row.net),
    paid: Number(paid), available: Number(row.net - committed), remaining: Number(row.net - paid),
    payments: row.payments.map((payment) => ({ ...payment, amount: Number(payment.amount) })),
    corrections: row.corrections.map((correction) => ({
      ...correction, before: Number(correction.before), after: Number(correction.after), at: Number(correction.at),
    })),
  };
}

function compute(draft: SalaryDraft) {
  const fixed = draft.mode === "fixed";
  if (!fixed && (!draft.work || !draft.rate)) throw badRequest("کارکرد و نرخ معتبر را وارد کنید.");
  // The source screen rounds timed salaries to one toman before converting to stored rials.
  const base = fixed ? draft.base : Math.round((draft.work! * draft.rate!) / 10) * 10;
  const net = base + draft.benefits.reduce((sum, entry) => sum + entry.amount, 0) - draft.deduction;
  if (!Number.isSafeInteger(base) || !Number.isSafeInteger(net) || net < 0) throw badRequest("مبالغ حقوق معتبر نیست.");
  return {
    mode: draft.mode, work: fixed ? null : draft.work, rate: fixed ? null : BigInt(draft.rate!),
    base: BigInt(base), benefits: draft.benefits, deduction: BigInt(draft.deduction), net: BigInt(net), note: draft.note,
  };
}

async function recordPayrollExpense(
  db: Prisma.TransactionClient,
  record: RecordWithHistory,
  payment: RecordWithHistory["payments"][number],
  date: string,
  userId: string,
) {
  await db.txn.create({ data: {
    id: "payroll-" + payment.id, kind: "هزینه — حقوق", direction: "expense", amount: Number(payment.amount),
    at: date, who: record.staffName, note: record.start + " تا " + record.end,
    byUserId: userId, createdAt: BigInt(Date.now()),
  } });
}

export async function listPayroll() {
  const records = await prisma.payrollRecord.findMany({ include, orderBy: { start: "desc" } });
  return { items: records.map(toRow) };
}

export async function savePayroll(command: PayrollCommand, actor: { name: string; userId: string }) {
  try {
    return await prisma.$transaction(async (db) => {
      if (command.action === "create") {
        if (command.start > command.end) throw badRequest("تاریخ پایان دوره قبل از شروع است.");
        const staff = await db.staffMember.findUnique({ where: { id: command.staffId }, include: { position: true } });
        if (!staff) throw notFound("کارمند پیدا نشد.");
        const same = await db.payrollRecord.findUnique({
          where: { staffId_start_end: { staffId: staff.id, start: command.start, end: command.end } }, include,
        });
        if (same) return toRow(same);
        const overlap = await db.payrollRecord.findFirst({
          where: { staffId: staff.id, start: { lte: command.end }, end: { gte: command.start } },
        });
        if (overlap && !command.confirmOverlap) throw conflict("این دوره با دورهٔ دیگری هم‌پوشانی دارد. برای تأیید دوباره ثبت حقوق را بزنید.");
        return toRow(await db.payrollRecord.create({
          data: { ...compute(command), staffId: staff.id, staffName: staff.name, position: staff.position.name, start: command.start, end: command.end }, include,
        }));
      }

      const record = await db.payrollRecord.findUnique({ where: { id: command.id }, include });
      if (!record) throw notFound("ردیف حقوق پیدا نشد.");
      if (record.version !== command.version) throw conflict("ردیف حقوق تغییر کرده است. آخرین وضعیت را بررسی کنید.");
      const where = { id: record.id, version: command.version };
      const version = { increment: 1 };
      const { committed } = totals(record);
      const today = instantToJalaliIso(Date.now());

      if (command.action === "correct") {
        const result = compute(command);
        if (result.net < committed) throw badRequest("حقوق اصلاح‌شده از مجموع پرداخت‌ها و چک‌های ثبت‌شده کمتر است.");
        return toRow(await db.payrollRecord.update({ where, include, data: {
          ...result, version, corrections: { create: { reason: command.reason, before: record.net, after: result.net, actor: actor.name, at: BigInt(Date.now()) } },
        } }));
      }
      if (command.action === "pay") {
        const newTotal = BigInt(command.cash) + command.cheques.reduce((sum, cheque) => sum + BigInt(cheque.amount), 0n);
        if (newTotal <= 0n || newTotal > record.net - committed) throw badRequest("مبلغ پرداخت باید در محدودهٔ ماندهٔ قابل پرداخت باشد.");
        if (command.cheques.some((cheque) => cheque.due < today)) throw badRequest("سررسید چک باید امروز یا بعد از آن باشد.");
        const create = command.cheques.map((cheque) => ({
          method: "cheque", amount: BigInt(cheque.amount), reference: cheque.reference, date: today, due: cheque.due,
        }));
        const updated = await db.payrollRecord.update({ where, include, data: { version, payments: { create: [
          ...(command.cash > 0 ? [{ method: "cash", amount: BigInt(command.cash), reference: command.cashReference, date: today }] : []),
          ...create,
        ] } } });
        const previous = new Set(record.payments.map(({ id }) => id));
        const cash = updated.payments.find((entry) => entry.method === "cash" && !previous.has(entry.id));
        if (cash) await recordPayrollExpense(db, record, cash, today, actor.userId);
        return toRow(updated);
      }
      const cheque = record.payments.find((entry) => entry.id === command.paymentId && entry.method === "cheque");
      if (!cheque || cheque.clearedOn !== null) throw conflict("چک در انتظار وصول پیدا نشد.");
      if (command.date < cheque.date || command.date > today) throw badRequest("تاریخ وصول معتبر نیست.");
      const updated = await db.payrollRecord.update({ where, include, data: { version, payments: {
        update: { where: { id: cheque.id, clearedOn: null }, data: { clearedOn: command.date } },
      } } });
      await recordPayrollExpense(db, record, cheque, command.date, actor.userId);
      return toRow(updated);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025", "P2034"].includes(error.code)) {
      throw conflict("ردیف حقوق تغییر کرده است. فهرست را دوباره باز کنید.");
    }
    throw error;
  }
}
