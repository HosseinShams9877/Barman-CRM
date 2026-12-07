/**
 * سرویس حساب‌های مشتری — منطق کسب‌وکار (CD-04 گام ۴ / CD-02).
 *
 * قوانین کسب‌کار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - شناسه با پیشوند `AC-` و شمارنده از SEQ0.AC = ۱۰۰ (app/core.js:۳۶۴).
 *  - شماره تلفن نرمال‌شده یکتا است بین **همه** حساب‌ها؛ تکرار → ۴۰۹ با
 *    پیام Demo (app/order.js:۲۸۸: «این شماره برای «X» ثبت شده؛ از فهرست
 *    انتخابش کنید»).
 *  - مهر زمان: UTC ms (CD-07 / CLAUDE.md §۸).
 *  - `unknown` یعنی سرنخ بدون حساب شناخته‌شده (app/lead-core.js:۵۷).
 */
import { z } from "zod";
import { prisma } from "@core/database/client";
import { nextPrefixedId } from "@core/database";
import { issueDocumentNumber } from "@modules/settings/services/document-numbering.service";
import { badRequest, conflict, notFound } from "@core/errors";
import { assertAccountType } from "./account-type.service";
import { calcOrder } from "@modules/orders/services/order.service";
import { getSettings } from "@modules/settings";
import type { AccountDetail, AccountListItem, AccountListResult } from "../types/account.types";
import {
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from "../schemas/account.schema";
import type { Prisma } from "@prisma/client";

type CreateInput = z.infer<typeof createAccountSchema>;
type UpdateInput = z.infer<typeof updateAccountSchema>;
type ListQuery = z.infer<typeof listAccountsQuerySchema>;

/**
 * ردیف حساب با سفارش‌ها — برای محاسبه خلاصه خرید (admin.js:87):
 * تعداد سفارش، مجموع خرید و مانده بدهی.
 */
type AccountListRow = Prisma.AccountGetPayload<{
  include: {
    phones: true;
    contacts: { select: { id: true } };
    leads: { select: { id: true } };
    orders: {
      include: {
        items: { select: { qty: true, price: true, discount: true } };
        payments: { select: { void: true; amount: true } };
        cheques: { select: { status: true; amount: true } };
      };
    };
  };
}>;

/**
 * خلاصه خرید حساب — معادل Demo app/admin.js:87:
 *   os = سفارش‌های حساب؛ tot = مجموع ارزش؛ bal = max(0, total − paid).
 * مبالغ محاسبه می‌شوند، نه ذخیره‌شده (CD-29 — calc در زمان نمایش).
 */
function orderStatsOf(
  a: AccountListRow,
  vat: number,
): Pick<AccountListItem, "orderCount"> & { purchaseTotal: number; balance: number } {
  let purchaseTotal = 0;
  let balance = 0;
  for (const o of a.orders) {
    const calc = calcOrder(o.items, {
      discPct: o.discPct,
      discAmt: o.discAmt,
      ship: o.ship,
      install: o.install,
      noVat: o.noVat,
      vat,
    });
    purchaseTotal += calc.total;
    const paid = o.payments
      .filter((p) => !p.void)
      .reduce((sum, p) => sum + p.amount, 0) + o.cheques
      .filter((c) => c.status === "clear")
      .reduce((sum, c) => sum + c.amount, 0);
    balance += Math.max(0, calc.total - paid);
  }
  return { orderCount: a.orders.length, purchaseTotal, balance };
}

/** تبدیل رکورد Prisma به آیتم لیست (بدون مخاطبین کامل). */
function toListItem(
  a: AccountListRow,
  vat: number,
  hideMoney: boolean,
  kindLabels: Map<string, string>,
): AccountListItem {
  const stats = orderStatsOf(a, vat);
  return {
    id: a.id,
    ...(a.invoiceNumber ? { invoiceNumber: a.invoiceNumber } : {}),
    name: a.name,
    kind: a.kind,
    /** برچسب فارسی نوع از جدول داینامیک AccountType (فاز ۱۰). */
    kindLabel: kindLabels.get(a.kind) ?? a.kind,
    active: a.active,
    address: a.address,
    city: a.city,
    email: a.email,
    nid: a.nid,
    note: a.note,
    phones: a.phones
      .map((p) => ({ id: p.id, kind: p.kind, number: p.number }))
      .sort((x, y) => x.kind.localeCompare(y.kind)),
    contactCount: a.contacts.length,
    leadCount: a.leads.length,
    orderCount: stats.orderCount,
    ...(hideMoney ? {} : { purchaseTotal: stats.purchaseTotal, balance: stats.balance }),
    createdAt: Number(a.createdAt),
  };
}

/**
 * لیست حساب‌ها — جستجو روی نام/شماره/شهر، صفحه‌بندی.
 * `includeInactive === false` حساب‌های غیرفعال را پنهان می‌کند.
 *
 * خلاصه خرید (تعداد سفارش/مجموع/مانده — admin.js:87) برای هر حساب
 * محاسبه می‌شود؛ مبالغ فقط برای نقش‌های دارای money.view ارسال
 * می‌شوند (R-32 — فیلتر در سرور).
 */
export async function listAccounts(query: ListQuery, hideMoney = false): Promise<AccountListResult> {
  const where: Prisma.AccountWhereInput = {};
  if (!query.includeInactive) where.active = true;
  if (query.q.length > 0) {
    where.OR = [
      { name: { contains: query.q } },
      { id: { contains: query.q } },
      { invoiceNumber: { contains: query.q } },
      { phones: { some: { number: { contains: query.q } } } },
      { address: { contains: query.q } },
      { city: { contains: query.q } },
    ];
  }

  // فیلتر تب فعال/غیرفعال و نوع حساب (فاز ۱۰).
  if (query.active !== undefined) where.active = query.active;
  if (query.kind) where.kind = query.kind;

  const settings = await getSettings();
  const typeRows = await prisma.accountType.findMany({ select: { key: true, label: true } });
  const kindLabels = new Map(typeRows.map((t) => [t.key, t.label]));
  const [total, rows] = await Promise.all([
    prisma.account.count({ where }),
    prisma.account.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        phones: true,
        contacts: { select: { id: true } },
        leads: { select: { id: true } },
        orders: {
          include: {
            items: { select: { qty: true, price: true, discount: true } },
            payments: { select: { void: true, amount: true } },
            cheques: { select: { status: true, amount: true } },
          },
        },
      },
    }),
  ]);

  return {
    items: rows.map((a) => toListItem(a, settings.vat, hideMoney, kindLabels)),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

/** حساب کامل با مخاطبین — ۴۰۴ اگر نبود. */
export async function getAccount(id: string): Promise<AccountDetail> {
  const a = await prisma.account.findUnique({
    where: { id },
    include: {
      phones: true,
      contacts: true,
      leads: { select: { id: true } },
      orders: {
        include: {
          items: { select: { qty: true, price: true, discount: true } },
          payments: { select: { void: true, amount: true } },
          cheques: { select: { status: true, amount: true } },
        },
      },
    },
  });
  if (!a) throw notFound("حساب مورد نظر پیدا نشد.");

  const settings = await getSettings();
  const typeRows = await prisma.accountType.findMany({ select: { key: true, label: true } });
  const kindLabels = new Map(typeRows.map((t) => [t.key, t.label]));
  return {
    ...toListItem(
      {
        ...a,
        contacts: a.contacts.map((c) => ({ id: c.id })),
      },
      settings.vat,
      false,
      kindLabels,
    ),
    contacts: a.contacts
      .map((c) => ({ id: c.id, name: c.name, role: c.role, phone: c.phone }))
      .sort((x, y) => x.name.localeCompare(y.name, "fa")),
  };
}

/**
 * بررسی تکراری‌بودن شماره نرمال‌شده در **سایر** حساب‌ها.
 * قانون Demo: هر شماره فقط روی یک حساب ثبت می‌شود (order.js:۲۸۸).
 *
 * @param numbers  شماره‌های نرمال‌شده درخواست.
 * @param excludeAccountId حسابی که باید از بررسی مستثنی شود (ویرایش).
 */
async function assertPhonesAvailable(
  numbers: string[],
  excludeAccountId: string | null,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  if (numbers.length === 0) return;
  const dup = await db.accountPhone.findFirst({
    where: {
      number: { in: numbers },
      ...(excludeAccountId ? { accountId: { not: excludeAccountId } } : {}),
    },
    include: { account: { select: { name: true } } },
  });
  if (dup) {
    const label = dup.account.name || "اکانت دیگر";
    throw conflict(`این شماره برای «${label}» ثبت شده؛ از فهرست انتخابش کنید.`);
  }
}

/** ایجاد حساب — شناسه `AC-<n>`، مهر زمان UTC ms. */
export async function createAccount(input: CreateInput, ownerId?: string, transaction?: Prisma.TransactionClient): Promise<AccountDetail> {
  const db = transaction ?? prisma;
  // نوع داینامیک (فاز ۱۰) — وجود نوع و الزام نام بر اساس AccountType.
  const kindType = await assertAccountType(input.kind);
  if (kindType.requiresName && input.name.trim().length === 0) {
    throw badRequest("نام حساب برای این نوع اجباری است.");
  }
  await assertPhonesAvailable(
    input.phones.map((p) => p.number),
    null,
    db,
  );

  const ids = await db.account.findMany({ select: { id: true } });
  const id = nextPrefixedId("AC", ids.map((a) => a.id));
  const now = Date.now();

  const settings = await getSettings();
  const create = async (db: Prisma.TransactionClient) => db.account.create({
    data: {
      id,
      ...(ownerId ? { ownerId } : {}),
      ...(settings.invoiceNumbering ? { invoiceNumber: await issueDocumentNumber(db, "AC", settings.invoiceNumbering) } : {}),
      name: input.name,
      kind: input.kind,
      ...(input.partyKind ? { partyKind: input.partyKind } : {}),
      active: input.active,
      address: input.address,
      city: input.city,
      email: input.email,
      nid: input.nid,
      note: input.note,
      createdAt: now,
      updatedAt: now,
      phones: { create: input.phones },
      contacts: { create: input.contacts },
    },
    include: {
      phones: true,
      contacts: true,
      leads: { select: { id: true } },
      orders: {
        include: {
          items: { select: { qty: true, price: true, discount: true } },
          payments: { select: { void: true, amount: true } },
          cheques: { select: { status: true, amount: true } },
        },
      },
    },
  });

  const a = !transaction && settings.invoiceNumbering ? await prisma.$transaction(create) : await create(db);
  const typeRows = await db.accountType.findMany({ select: { key: true, label: true } });
  const kindLabels = new Map(typeRows.map((t) => [t.key, t.label]));
  return {
    ...toListItem({ ...a, contacts: a.contacts.map((c) => ({ id: c.id })) }, settings.vat, false, kindLabels),
    contacts: a.contacts.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      phone: c.phone,
    })),
  };
}

/**
 * ویرایش حساب — `phones`/`contacts` ارسالی **جایگزین کامل** می‌شوند.
 *
 * پیاده‌سازی: چون Prisma به‌صورت اتمیک جایگزینی روابط many را پشتیبانی
 * نمی‌کند، ابتدا رکوردهای قدیمی حذف و سپس جدیدها در یک تراکنش ایجاد
 * می‌شوند.
 */
export async function updateAccount(id: string, input: UpdateInput): Promise<AccountDetail> {
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) throw notFound("حساب مورد نظر پیدا نشد.");

  if (input.kind !== undefined) {
    const kindType = await assertAccountType(input.kind);
    const nextName = input.name ?? existing.name;
    if (kindType.requiresName && nextName.trim().length === 0) {
      throw badRequest("نام حساب برای این نوع اجباری است.");
    }
  }

  if (input.phones) {
    await assertPhonesAvailable(
      input.phones.map((p) => p.number),
      id,
    );
  }

  const now = Date.now();
  const a = await prisma.$transaction(async (tx) => {
    if (input.phones) {
      await tx.accountPhone.deleteMany({ where: { accountId: id } });
    }
    if (input.contacts) {
      await tx.accountContact.deleteMany({ where: { accountId: id } });
    }
    return tx.account.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.nid !== undefined ? { nid: input.nid } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        updatedAt: now,
        ...(input.phones ? { phones: { create: input.phones } } : {}),
        ...(input.contacts ? { contacts: { create: input.contacts } } : {}),
      },
      include: {
        phones: true,
        contacts: true,
        leads: { select: { id: true } },
        orders: {
          include: {
            items: { select: { qty: true, price: true, discount: true } },
            payments: { select: { void: true, amount: true } },
            cheques: { select: { status: true, amount: true } },
          },
        },
      },
    });
  });

  const settings = await getSettings();
  const typeRows = await prisma.accountType.findMany({ select: { key: true, label: true } });
  const kindLabels = new Map(typeRows.map((t) => [t.key, t.label]));
  return {
    ...toListItem({ ...a, contacts: a.contacts.map((c) => ({ id: c.id })) }, settings.vat, false, kindLabels),
    contacts: a.contacts.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      phone: c.phone,
    })),
  };
}

/** غیرفعال‌سازی حساب (حذف نرم — حساب در لیست غیرفعال می‌رود). */
export async function deactivateAccount(id: string): Promise<void> {
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) throw notFound("حساب مورد نظر پیدا نشد.");

  await prisma.account.update({
    where: { id },
    data: { active: false, updatedAt: Date.now() },
  });
}
