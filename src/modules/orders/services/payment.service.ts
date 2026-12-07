/**
 * سرویس پرداخت‌ها و چک‌های سفارش — منطق کسب‌وکار (CD-04 گام ۴).
 *
 * قوانین کسب‌کار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - پرداخت‌ها و چک‌ها فقط روی سفارش لغو‌نشده ثبت می‌شوند.
 *  - جمع پرداخت‌های باطل‌نشده + چک‌های تأییدشده (clear) نباید از مبلغ کل
 *    سفارش بیشتر شود (PHASE_04 §۶ — تلورانس ۱ ریال، order.js:147 ok4).
 *  - چک جدید با وضعیت «hand» ثبت می‌شود (Demo: order_cheques) و فقط وقتی
 *    وضعیت به «clear» تغییر می‌کند به عنوان پرداخت تلقی می‌شود
 *    (core.js:245-250).
 *  - باطل‌کردن پرداخت (p.void — Demo) حذف نرم است و جمع را کم می‌کند.
 *  - تاریخ پرداخت/سررسید چک خالص `YYYY/MM/DD` با ارقام ASCII ذخیره
 *    می‌شود (CD-06).
 *  - noMoney (R-32): خروجی از طریق getOrder(hideMoney) فیلتر می‌شود.
 *
 * بررسی مجوز در Route Handler انجام می‌شود (CD-04 گام ۲) — این سرویس
 * فرض می‌کند فراخوانی مجاز است.
 */
import { z } from "zod";
import { prisma } from "@core/database/client";
import { badRequest, conflict, forbidden, notFound } from "@core/errors";
import { getSettings } from "@modules/settings";
import { Prisma } from "@prisma/client";
import { getOrder, calcOrder } from "./order.service";
import { matchInvoiceAllocations } from "../lib/invoiceAllocations";
import { isIncompleteCheque } from "../lib/cheque";
import { readInvoicePlan, readIssuedInvoice } from "../schemas/issued-invoice.schema";
import {
  PAYMENT_TOLERANCE,
  createChequeSchema,
  createPaymentSchema,
  readAgreementReceipts,
  updateChequeSchema,
  updatePaymentSchema,
} from "../schemas/order.schema";

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
export type CreateChequeInput = z.infer<typeof createChequeSchema>;
export type UpdateChequeInput = z.infer<typeof updateChequeSchema>;

type Actor = { userId: string; roles: string[] };

/** رکورد order با اقلام/پرداخت‌ها/چک‌ها برای محاسبه جمع. */
type MoneyRow = Prisma.OrderGetPayload<{
  include: { items: true; payments: true; cheques: true };
}>;

async function loadMoneyRow(id: string, actor: Actor, db: Prisma.TransactionClient = prisma): Promise<MoneyRow> {
  const ownerId = actor.roles.every((role) => role === "sales") ? actor.userId : undefined;
  const row = await db.order.findUnique({
    where: { id, ...(ownerId ? { ownerId } : {}) },
    include: { items: true, payments: true, cheques: true },
  });
  if (!row) throw notFound("سفارش مورد نظر پیدا نشد.");
  if (row.status === "cancelled") throw badRequest("سفارش لغو شده است.");
  return row;
}

/** جمع فعلی دریافتی‌ها — پرداخت‌های باطل‌نشده + چک‌های تأییدشده (core.js:245-250). */
export function paidOf(row: { payments: { void: boolean; amount: number }[]; cheques: { status: string; amount: number }[] }): number {
  const paySum = row.payments.filter((p) => !p.void).reduce((a, p) => a + p.amount, 0);
  const chqSum = row.cheques.filter((c) => c.status === "clear").reduce((a, c) => a + c.amount, 0);
  return paySum + chqSum;
}

/** مبلغ کل سفارش — محاسبه‌شده، نه ذخیره‌شده (CD-29). */
function totalOf(row: MoneyRow, vat: number): number {
  return readIssuedInvoice(row.issuedInvoice)?.calc.total ?? calcOrder(row.items, {
    discPct: row.discPct,
    discAmt: row.discAmt,
    ship: row.ship,
    install: row.install,
    noVat: row.noVat,
    vat,
  }).total;
}

/**
 * بررسی عدم تجاوز جمع دریافتی‌ها از مبلغ کل (PHASE_04 §۶).
 *
 * @param addition مبلغ جدیدی که به دریافتی‌ها اضافه می‌شود.
 * @throws badRequest اگر جمع از کل بیشتر شود.
 */
function assertWithinTotal(row: MoneyRow, addition: number, vat: number): void {
  const total = totalOf(row, vat);
  const sum = paidOf(row) + addition;
  if (sum > total + PAYMENT_TOLERANCE) {
    throw badRequest("مبلغ پرداختی از مبلغ کل سفارش بیشتر است.");
  }
}

function assertWithinTerm(row: MoneyRow, planIndex: number, addition: number) {
  const terms = readInvoicePlan(row.issuedInvoice);
  const term = terms?.[planIndex];
  if (!terms || !term) throw badRequest("ردیف برنامه پرداخت پیدا نشد.");
  const settled = [
    ...row.payments.filter((payment) => !payment.void && payment.amount > 0)
      .map((payment) => ({ ...payment, id: `payment-${payment.id}`, due: null })),
    ...row.cheques.filter((cheque) => cheque.status === "clear" && cheque.amount > 0)
      .map((cheque) => ({ ...cheque, id: `cheque-${cheque.id}`, kind: "cheque" })),
  ];
  const allocated = matchInvoiceAllocations(terms, settled).payments[planIndex] ?? [];
  if (allocated.reduce((sum, receipt) => sum + receipt.amount, addition) > term.amount) {
    throw badRequest("مبلغ پرداختی از مانده این ردیف بیشتر است.");
  }
}

/** ثبت پرداخت دریافتی — نقد یا کارتی (KIND — core.js:242). */
export async function createPayment(
  orderId: string,
  input: CreatePaymentInput,
  actor: Actor,
  hideMoney: boolean,
) {
  const settings = await getSettings();
  try {
    await prisma.$transaction(async (tx) => {
      const row = await loadMoneyRow(orderId, actor, tx);
      assertWithinTotal(row, input.amount, settings.vat);
      if (input.planIndex !== undefined) assertWithinTerm(row, input.planIndex, input.amount);
      await tx.orderPayment.create({
        data: {
          orderId,
          planIndex: input.planIndex,
          kind: input.kind,
          amount: input.amount,
          date: input.date,
          bank: input.bank ?? "",
          account: input.account ?? "",
          note: input.note,
          byUserId: actor.userId,
          createdAt: Date.now(),
        },
      });
      await logPayment(orderId, actor, `پرداخت ${input.kind === "cash" ? "نقدی" : "کارتی"} ثبت شد.`, tx);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw conflict("پرداخت‌های این سفارش تغییر کرده است. دوباره تلاش کنید.");
    }
    throw error;
  }
  return getOrder(orderId, hideMoney);
}

/** باطل‌کردن یا یادداشت پرداخت (p.void — Demo). */
export async function updatePayment(
  orderId: string,
  paymentId: string,
  input: UpdatePaymentInput,
  actor: Actor,
  hideMoney: boolean,
) {
  const row = await loadMoneyRow(orderId, actor);
  const payment = row.payments.find((p) => p.id === paymentId);
  if (!payment) throw notFound("پرداخت مورد نظر پیدا نشد.");

  if (input.void !== undefined) {
    // باطل‌کردن جمع را کم می‌کند — نیازی به بررسی سقف نیست.
    await prisma.orderPayment.update({
      where: { id: paymentId },
      data: { void: input.void },
    });
    await logPayment(orderId, actor, input.void ? "پرداخت باطل شد." : "باطل‌کردن پرداخت لغو شد.");
  }
  if (input.note !== undefined) {
    await prisma.orderPayment.update({
      where: { id: paymentId },
      data: { note: input.note },
    });
  }
  return getOrder(orderId, hideMoney);
}

/** ثبت چک دریافتی — وضعیت اولیه «hand» (نزد ما — Demo). */
export async function createCheque(
  orderId: string,
  input: CreateChequeInput,
  actor: Actor,
  hideMoney: boolean,
) {
  await loadMoneyRow(orderId, actor);
  // چک «hand» جزو دریافتی‌ها حساب نمی‌شود — فقط چک «clear» (core.js:245-250).

  await prisma.orderCheque.create({
    data: {
      orderId,
      sayad: input.sayad,
      amount: input.amount,
      due: input.due,
      status: "hand",
      bank: input.bank,
      owner: input.owner,
      note: input.note,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  });
  await logPayment(orderId, actor, "چک دریافتی ثبت شد.");
  return getOrder(orderId, hideMoney);
}

/** ویرایش چک — وضعیت بانکی و اطلاعات (fin). */
export async function updateCheque(
  orderId: string,
  chequeId: string,
  input: UpdateChequeInput,
  actor: Actor,
  hideMoney: boolean,
) {
  if (input.completion) {
    await saveIncompleteCheque(orderId, chequeId, input.completion, actor);
    return getOrder(orderId, hideMoney);
  }
  const row = await loadMoneyRow(orderId, actor);
  const cheque = row.cheques.find((c) => c.id === chequeId);
  if (!cheque) throw notFound("چک مورد نظر پیدا نشد.");

  const becomesClear = input.status === "clear" && cheque.status !== "clear";
  const now = Date.now();
  if (becomesClear) {
    const settings = await getSettings();
    assertWithinTotal(row, cheque.amount, settings.vat);
  }

  await prisma.orderCheque.update({
    where: { id: chequeId },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(becomesClear ? { clearedAt: BigInt(now) }
        : input.status !== undefined && input.status !== "clear" ? { clearedAt: null } : {}),
      ...(input.sayad !== undefined ? { sayad: input.sayad } : {}),
      ...(input.due !== undefined ? { due: input.due } : {}),
      ...(input.bank !== undefined ? { bank: input.bank } : {}),
      ...(input.owner !== undefined ? { owner: input.owner } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
      updatedAt: now,
    },
  });
  if (becomesClear) {
    await logPayment(orderId, actor, "چک وصول شد.");
  }
  return getOrder(orderId, hideMoney);
}

async function loadIncompleteCheque(orderId: string, chequeId: string, actor: Actor, db: Prisma.TransactionClient) {
  if (!actor.roles.some((role) => role === "management" || role === "finance")) {
    throw forbidden("تکمیل اطلاعات چک مجاز نیست.");
  }
  const order = await loadMoneyRow(orderId, actor, db);
  const cheque = order.cheques.find((row) => row.id === chequeId);
  if (order.stage < 6 || !cheque) throw notFound("چک مورد نظر پیدا نشد.");
  return { order, cheque, stored: readAgreementReceipts(order.agreed) };
}

export async function readChequeCompletion(orderId: string, chequeId: string, actor: Actor) {
  const { cheque, stored } = await loadIncompleteCheque(orderId, chequeId, actor, prisma);
  if (!isIncompleteCheque(cheque)) throw conflict("اطلاعات چک قبلاً تکمیل شده است.");
  const fields = stored?.chequeDetails[chequeId];
  const { company } = await getSettings();
  return { revision: Number(cheque.updatedAt), due: cheque.due, details: {
    serial: fields?.serial ?? "", branch: fields?.branch ?? "", nid: fields?.nid ?? "", acc: fields?.acc ?? "",
    payee: fields?.payee || company.name, sayad: cheque.sayad, bank: cheque.bank, owner: cheque.owner,
  } };
}

async function saveIncompleteCheque(orderId: string, chequeId: string, input: NonNullable<UpdateChequeInput["completion"]>, actor: Actor) {
  const stale = () => conflict("این چک تغییر کرده است. آن را دوباره باز کنید.");
  try {
    await prisma.$transaction(async (tx) => {
      const { order, cheque, stored } = await loadIncompleteCheque(orderId, chequeId, actor, tx);
      if (input.revision !== Number(cheque.updatedAt) || !isIncompleteCheque(cheque)) throw stale();
      const { sayad, bank, owner } = input.details;
      if (sayad && sayad !== cheque.sayad) {
        const duplicate = await Promise.all([
          tx.orderCheque.findFirst({ where: { sayad, id: { not: chequeId } } }),
          tx.buyCheque.findFirst({ where: { sayad } }),
          tx.accountingCheque.findFirst({ where: { sayad } }),
        ]);
        if (duplicate.some(Boolean)) throw conflict("این شناسه روی برگ دیگری ثبت شده است.");
      }
      const updatedAt = Math.max(Date.now(), input.revision + 1);
      const identity = { sayad, bank, owner, due: input.due };
      await tx.orderCheque.update({ where: { id: chequeId, orderId, updatedAt: cheque.updatedAt }, data: { ...identity, updatedAt } });
      const currentAgreement = order.agreed && typeof order.agreed === "object" && !Array.isArray(order.agreed) ? order.agreed : {};
      await tx.order.update({ where: { id: orderId, updatedAt: order.updatedAt }, data: {
        updatedAt: Math.max(updatedAt, Number(order.updatedAt) + 1),
        agreed: { ...currentAgreement, chequeDetails: { ...stored?.chequeDetails, [chequeId]: input.details } },
      } });
      const status = isIncompleteCheque(identity) ? "به‌روز شد" : "تکمیل شد";
      await logPayment(orderId, actor, `اطلاعات چک ${cheque.amount / 10} تومان ${status}`, tx);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2034")) throw stale();
    throw error;
  }
}

/** ورودی تاریخچه پرداخت — یادداشت بدون تغییر مرحله (kind "stage"). */
async function logPayment(orderId: string, actor: Actor, note: string, db: Prisma.TransactionClient = prisma): Promise<void> {
  await db.orderStageLog.create({
    data: {
      orderId,
      fromStage: null,
      toStage: 0,
      at: Date.now(),
      byUserId: actor.userId,
      note,
      kind: "stage",
    },
  });
}
