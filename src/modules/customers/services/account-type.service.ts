/**
 * سرویس انواع حساب — فاز ۱۰ (داینامیک و قابل ویرایش توسط ادمین).
 *
 * قوانین:
 *  - `Account.kind` کلید پایدار یک ردیف `AccountType` است.
 *  - نوع `unknown` سیستمی است (سرنخ بدون حساب — app/lead-core.js:57):
 *    قابل حذف نیست و requiresName آن همیشه false است.
 *  - حذف نوعی که حساب فعال/غیرفعالی به آن ارجاع دارد ممنوع است (۴۰۹).
 *  - کلید جدید یکتاست؛ برچسب قابل ویرایش است.
 */
import { prisma } from "@core/database/client";
import { DEFAULT_ACCOUNT_TYPES, ensureDefaultAccountTypes } from "@core/database/account-types";
import { badRequest, conflict, notFound } from "@core/errors";
import type {
  CreateAccountTypeInput,
  UpdateAccountTypeInput,
} from "../schemas/account-type.schema";

/** نوع حساب برای نمایش/فرم. */
export type AccountTypeRow = {
  key: string;
  label: string;
  sort: number;
  requiresName: boolean;
  system: boolean;
  /** تعداد حساب‌های ارجاع‌دهنده — برای UI حذف. */
  usageCount: number;
};

function toRow(
  t: {
    key: string;
    label: string;
    sort: number;
    requiresName: boolean;
    system: boolean;
  },
  usageCount = 0,
): AccountTypeRow {
  return {
    key: t.key,
    label: t.label,
    sort: t.sort,
    requiresName: t.requiresName,
    system: t.system,
    usageCount,
  };
}

/** همه انواع حساب — مرتب بر اساس sort و سپس برچسب. */
export async function listAccountTypes(): Promise<AccountTypeRow[]> {
  const findTypes = () => prisma.accountType.findMany({ orderBy: [{ sort: "asc" }, { label: "asc" }] });
  const [initialRows, counts] = await Promise.all([
    findTypes(),
    prisma.account.groupBy({ by: ["kind"], _count: { _all: true } }),
  ]);
  let rows = initialRows;
  if (!rows.some((row) => row.key === "unknown")) {
    await ensureDefaultAccountTypes();
    rows = await findTypes();
  }
  const countMap = new Map(counts.map((c) => [c.kind, c._count._all]));
  return rows.map((r) => toRow(r, countMap.get(r.key) ?? 0));
}

/** خواندن یک نوع — ۴۰۴ اگر نبود. */
export async function getAccountType(key: string): Promise<AccountTypeRow> {
  const row = await prisma.accountType.findUnique({ where: { key } });
  if (!row) throw notFound("نوع حساب پیدا نشد.");
  return toRow(row);
}

/**
 * اطمینان از وجود نوع — برای اعتبارسنجی Account.kind در ایجاد/ویرایش.
 * نوع ناشناخته → ۴۰۰ با پیام فارسی.
 */
export async function assertAccountType(key: string): Promise<AccountTypeRow> {
  let row = await prisma.accountType.findUnique({ where: { key } });
  if (!row && DEFAULT_ACCOUNT_TYPES.some((type) => type.key === key)) {
    await ensureDefaultAccountTypes();
    row = await prisma.accountType.findUnique({ where: { key } });
  }
  if (!row) throw badRequest("نوع حساب انتخاب‌شده معتبر نیست.");
  return toRow(row);
}

/** کلید یکتا از برچسب — اگر کلید وارد نشده باشد. */
function fallbackKey(): string {
  return `type-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** ایجاد نوع حساب جدید. */
export async function createAccountType(input: CreateAccountTypeInput): Promise<AccountTypeRow> {
  await ensureDefaultAccountTypes();
  const key = input.key ?? fallbackKey();
  const dup = await prisma.accountType.findUnique({ where: { key } });
  if (dup) throw conflict("این کلید نوع قبلاً استفاده شده است.");
  const now = Date.now();
  const maxSort = await prisma.accountType.findFirst({ orderBy: { sort: "desc" }, select: { sort: true } });
  const created = await prisma.accountType.create({
    data: {
      key,
      label: input.label,
      requiresName: input.requiresName,
      sort: input.sort ?? (maxSort?.sort ?? 0) + 1,
      system: false,
      createdAt: now,
      updatedAt: now,
    },
  });
  return toRow(created);
}

/** ویرایش برچسب/نیاز به نام/ترتیب — کلید ثابت است. */
export async function updateAccountType(
  key: string,
  input: UpdateAccountTypeInput,
): Promise<AccountTypeRow> {
  const existing = await prisma.accountType.findUnique({ where: { key } });
  if (!existing) throw notFound("نوع حساب پیدا نشد.");

  const updated = await prisma.accountType.update({
    where: { key },
    data: {
      ...(input.label !== undefined ? { label: input.label } : {}),
      // نوع سیستمی unknown همیشه نام‌اختیاری است (lead-core.js:57).
      ...(existing.system
        ? { requiresName: false }
        : input.requiresName !== undefined
          ? { requiresName: input.requiresName }
          : {}),
      ...(input.sort !== undefined ? { sort: input.sort } : {}),
      updatedAt: Date.now(),
    },
  });
  return toRow(updated);
}

/** حذف نوع — سیستمی یا در حال استفاده مجاز نیست. */
export async function deleteAccountType(key: string): Promise<void> {
  const existing = await prisma.accountType.findUnique({ where: { key } });
  if (!existing) throw notFound("نوع حساب پیدا نشد.");
  if (existing.system) throw conflict("نوع سیستمی قابل حذف نیست.");
  const used = await prisma.account.count({ where: { kind: key } });
  if (used > 0) {
    throw conflict(`این نوع برای ${used} حساب استفاده شده و قابل حذف نیست.`);
  }
  await prisma.accountType.delete({ where: { key } });
}
