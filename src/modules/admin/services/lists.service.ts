/**
 * سرویس ۷ فهرست ثابت — PHASE_07 §۵.
 *
 * قوانین کسب‌وکار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - هفت کلید ثابت (admin.js:131 — LNAMES).
 *  - ذخیره همه فهرست‌ها با هم (admin.js:174) — هر مورد در یک خط،
 *    trim و حذف موارد خالی.
 *  - هر فهرست در یک ردیف `List` با کلید یکتا.
 *  - `rev` در هر ذخیره یک واحد افزایش می‌یابد (R-06).
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict } from "@core/errors";
import { LIST_KEYS, LIST_LABELS, type ListKey } from "../constants/lists";
import type { ListsSaveInput } from "../schemas/admin.schema";

/** یک فهرست با برچسب فارسی. */
export type ListRow = {
  key: ListKey;
  label: string;
  items: string[];
  rev: number | null;
};

export type ListRevisions = Record<ListKey, number | null>;

/** همه ۷ فهرست — ردیف‌های غایب با فهرست خالی برمی‌گردند. */
export async function listLists(): Promise<ListRow[]> {
  const rows = await prisma.list.findMany();
  const map = new Map(rows.map((row) => [row.key, row]));

  return LIST_KEYS.map((key) => {
    const row = map.get(key);
    return {
      key,
      label: LIST_LABELS[key],
      items: Array.isArray(row?.items) ? row.items.filter((item): item is string => typeof item === "string") : [],
      rev: row?.rev ?? null,
    };
  });
}

/**
 * ذخیره فهرست‌ها — فقط کلیدهای ۷گانه پذیرفته می‌شوند (admin.js:174).
 *
 * کلیدهای ناشناخته در لایه Zod رد می‌شوند؛ اینجا هر کلید معتبر را
 * upsert می‌کنیم.
 */
export async function saveLists(input: ListsSaveInput, revisions: Partial<ListRevisions>): Promise<ListRow[]> {
  const ts = Date.now();
  try {
    await prisma.$transaction(LIST_KEYS.flatMap((key) => {
      const items = input.lists[key];
      if (!items) return [];
      const create = { key, items, updatedAt: ts };
      const update = { items, updatedAt: ts, rev: { increment: 1 } };
      const rev = revisions[key];
      if (rev === undefined) throw badRequest("نسخهٔ فهرست مشخص نشده است. صفحه را دوباره باز کنید.");
      return [rev === null ? prisma.list.create({ data: create }) : prisma.list.update({ where: { key, rev }, data: update })];
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025", "P2034"].includes(error.code)) {
      throw conflict("داده‌ها در پنجره دیگری تغییر کرده‌اند. تغییر را دوباره وارد کنید.");
    }
    throw error;
  }

  return listLists();
}
