/**
 * نوع خرید — منبع: app/buy.js:13 و app/buy.js:91.
 *
 *   raw    → خرید مواد اولیه برای کارگاه تولید؛ ورود به انبار `raw`.
 *   agency → خرید کالای نمایندگی برای انبار دپو؛ ورود به انبار `depot`.
 *
 * در Demo دکمه‌های رادیویی فرم خرید (app/buy.js:95):
 *   "مواد اولیه (برای کارگاه تولید)" | "کالای نمایندگی (برای انبار دپو)"
 *
 * فیلتر نقش (app/buy.js:13 — MY_KIND):
 *   production فقط خریدهای raw را می‌بیند؛ depot فقط agency را.
 */

export const BUY_KINDS = ["raw", "agency"] as const;

export type BuyKind = (typeof BUY_KINDS)[number];

/** برچسب فارسی نوع خرید — برای نمایش در UI (app/buy.js:17). */
export const BUY_KIND_LABELS: Readonly<Record<BuyKind, string>> = {
  raw: "مواد اولیه",
  agency: "نمایندگی",
};

/** انبار مقصد ورود خرید بر اساس نوع (app/fin-core.js:42 — b.kind). */
export const BUY_KIND_WAREHOUSE: Readonly<Record<BuyKind, "raw" | "depot">> = {
  raw: "raw",
  agency: "depot",
};

/** آیا این نوع خرید برای این نقش قابل مشاهده است؟ (app/buy.js:13/40) */
export function visibleBuyKinds(role: string | undefined): readonly BuyKind[] | null {
  if (role === "production") return ["raw"];
  if (role === "depot") return ["agency"];
  return null; // همه انواع (سایر نقش‌ها)
}
