/**
 * قالب‌بندی مبالغ — واحد نمایش **تومان** با ارقام لاتین و جداکننده «,».
 *
 * تصمیم واحد (CD-66): ذخیره‌سازی و محاسبات همچنان **ریال** است (CD-13)،
 * اما ورودی و نمایش هر دو **تومان** هستند. تبدیل فقط در لایه نمایش/ورودی:
 *   ریال → تومان: تقسیم بر ۱۰ (گرد به نزدیک‌ترین تومان)
 *   تومان → ریال: ضرب در ۱۰
 *
 * ارقام و جداکننده در همه مبالغ یکسان است: `en-US` با ویرگول (مثال:
 * 12500000 ریال → "1,250,000"). هیچ وابستگی به Intl/ICU وجود ندارد.
 */
import { toEnDigits, toFaDigits } from "./digits";

/** گروه‌بندی سه‌تایی ارقام لاتین با ویرگول — بدون Intl. */
export function groupThousands(value: number | string): string {
  const raw = String(value);
  const negative = raw.startsWith("-");
  const digits = negative ? raw.slice(1) : raw;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negative ? `-${grouped}` : grouped;
}

/** تبدیل ریال (ذخیره‌سازی) به تومان (نمایش) — گرد به نزدیک‌ترین تومان. */
export function rialToToman(rial: number | string | null | undefined): number {
  return Math.round((Number(rial) || 0) / 10);
}

/** تبدیل تومان (ورودی/نمایش) به ریال (ذخیره‌سازی). */
export function tomanToRial(toman: number | string | null | undefined): number {
  return Math.round((Number(toman) || 0) * 10);
}

/**
 * قالب‌بندی مبلغ ریالی به تومان با ارقام لاتین و جداکننده ویرگول.
 * ورودی نامعتبر ۰ می‌شود.
 */
export function formatToman(value: number | string | null | undefined): string {
  return groupThousands(rialToToman(value));
}

/** مبلغ به تومان با واحد — «1,250,000 تومان». */
export function formatTomanWithUnit(value: number | string | null | undefined): string {
  return `${formatToman(value)} تومان`;
}

/**
 * مقدار اولیهٔ ورودی مبلغ — از ریال ذخیره‌شده به رشتهٔ تومانِ
 * فرمت‌شده. مقدار خالی/null → رشته خالی (برای فیلد اختیاری).
 */
export function formatTomanInput(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" && value.trim().length === 0) return "";
  return groupThousands(rialToToman(value));
}

/**
 * قالب‌بندی زندهٔ متن ورودی (تومان) — فقط ارقام را نگه می‌دارد و
 * سه‌تایی جدا می‌کند. برای onChange ورودی‌های پول.
 */
export function formatTomanTyping(text: string): string {
  const digits = toEnDigits(String(text ?? "")).replace(/[^\d]/g, "");
  return digits.length > 0 ? groupThousands(digits) : "";
}

/**
 * تحلیل متن ورودی تومان → عدد تومان. ویرگول، فاصله، «٬» و ارقام فارسی
 * حذف/تبدیل می‌شوند. متن بدون رقم → NaN (برای اعتبارسنجی اجباری).
 */
export function parseTomanInput(text: string): number {
  const cleaned = toEnDigits(String(text ?? "")).replace(/[^\d.]/g, "");
  if (cleaned.length === 0 || cleaned === ".") return Number.NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : Number.NaN;
}

/** تحلیل متن ورودی تومان → مبلغ ریال برای payload API (NaN اگر خالی). */
export function parseTomanInputToRial(text: string): number {
  const toman = parseTomanInput(text);
  return Number.isNaN(toman) ? Number.NaN : tomanToRial(toman);
}

/**
 * قالب‌بندی عدد عمومی (Demo: num) — کمیت‌ها/تعدادها (نه پول):
 * بدون d: گرد به سه رقم اعشار، با d: دقیقاً d رقم اعشار با «٫» فارسی.
 */
export function formatNumber(
  value: number | string | null | undefined,
  decimals?: number,
): string {
  const v = Number(value) || 0;
  const s =
    decimals === undefined ? String(Math.round(v * 1000) / 1000) : v.toFixed(decimals);
  return toFaDigits(s).replace(".", "٫");
}
