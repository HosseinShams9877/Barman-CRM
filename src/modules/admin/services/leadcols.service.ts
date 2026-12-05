/**
 * سرویس ستون‌های بورد سرنخ — فاز ۸ (بازگرداندن تب leadcols در /admin).
 *
 * ذخیره‌سازی حداقلی (طبق دستور مالک): یک ردیف `List` با کلید
 * "leadcols" که items آن آرایه‌ای از اشیاء ستون است
 * ({stage, key, label, color}) — بدون تغییر schema یا migration.
 *
 * ثابت‌ها در ./constants/leadcols قرار دارند (بدون وابستگی سرور) تا
 * کامپوننت کلاینت بتواند آن‌ها را بدون کشیدن این سرویس import کند.
 * مقادیر پیش‌فرض — app/lead-core.js COLS0.
 */
import { prisma } from "@core/database/client";
import type { Prisma } from "@prisma/client";
import { defaultLeadRules, leadRulesSchema, type LeadRule, type LeadSettings } from "../schemas/lead-settings.schema";
import type { LeadStageKey } from "@modules/leads/constants/STAGE";
import {
  LEADCOLS_DEFAULT_COLOR,
  LEADCOLS_DEFAULTS,
} from "../constants/leadcols";

/** کلید ردیف List برای ستون‌های بورد. */
export const LEADCOLS_LIST_KEY = "leadcols";

export type LeadColumnDef = {
  stage: LeadStageKey;
  /** کلید یکتای ستون در مرحله. */
  key: string;
  /** عنوان فارسی ستون. */
  label: string;
  /** رنگ ستون (hex — از پالت Demo). */
  color: string;
};

/** پیش‌فرض‌های Demo (app/lead-core.js COLS0) — معادل ثابت‌های مشترک. */
export { LEADCOLS_DEFAULTS, LEADCOLS_DEFAULT_COLOR };


function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}



/** نرمال‌سازی ذخیره خام → ستون‌های معتبر. */
function normalize(raw: unknown): LeadColumnDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isRecord)
    .map((r) => {
      const stage = String(r["stage"] ?? "");
      const key = String(r["key"] ?? "");
      const label = String(r["label"] ?? "");
      const color = String(r["color"] ?? LEADCOLS_DEFAULT_COLOR);
      if (!stage || !key || !label) return null;
      return { stage, key, label, color } as LeadColumnDef;
    })
    .filter((x): x is LeadColumnDef => x !== null);
}

/**
 * خواندن ستون‌های بورد — در صورت نبود ردیف، پیش‌فرض‌های Demo.
 * نیازی به نوشتن ندارد (GET خالص).
 */
export async function getLeadSettings(db: Pick<Prisma.TransactionClient, "list"> = prisma) {
  const row = await db.list?.findUnique({ where: { key: LEADCOLS_LIST_KEY } });
  const raw = row?.items;
  const stored = normalize(isRecord(raw) ? raw.columns : raw);
  const rules = leadRulesSchema.safeParse(isRecord(raw) ? raw.rules : undefined);
  return { columns: stored.length > 0 ? stored : [...LEADCOLS_DEFAULTS], rules: rules.success ? rules.data : defaultLeadRules, configured: rules.success };
}

export async function getLeadCols(): Promise<LeadColumnDef[]> {
  return (await getLeadSettings()).columns;
}

/** ذخیره هم‌زمان ستون‌ها و مقصدهای پیگیری در همان ردیف List. */
export async function saveLeadCols({ columns, rules }: { columns: LeadSettings["columns"]; rules?: LeadRule[] }): Promise<LeadSettings["columns"]> {
  const items = rules ? { columns, rules } : columns;
  await prisma.list.upsert({
    where: { key: LEADCOLS_LIST_KEY },
    create: {
      key: LEADCOLS_LIST_KEY,
      items,
      updatedAt: Date.now(),
      rev: 0,
    },
    update: {
      items,
      updatedAt: Date.now(),
      rev: { increment: 1 },
    },
  });
  return columns;
}
