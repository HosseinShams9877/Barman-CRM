/**
 * انواع حساب مشتری — PHASE_03 §۳.۱ / §۶.
 *
 * این نوع‌ها قرارداد بین Route Handlerها و کامپوننت‌های UI هستند.
 * مبالغ در این ماژول وجود ندارند (حساب مشتری مبلغ ندارد — PHASE_03 §۶).
 */

/** ردیف تلفن حساب — `number` نرمال‌شده ذخیره می‌شود (core/formatting/phone). */
export type AccountPhoneRow = {
  id: string;
  kind: string;
  number: string;
};

/** ردیف مخاطب حساب. */
export type AccountContactRow = {
  id: string;
  name: string;
  role: string;
  phone: string;
};

/**
 * حساب برای نمایش در لیست — شمارش تلفن‌ها/مخاطبین و مالک سرنخ‌ها.
 *
 * فیلدهای شهر/ایمیل/شناسه ملی از Demo (app/admin.js:92) و خلاصه خرید
 * (admin.js:87): تعداد سفارش، مجموع خرید و مانده بدهی.
 */
export type AccountListItem = {
  invoiceNumber?: string;
  id: string;
  name: string;
  kind: string;
  /** برچسب فارسی نوع از جدول داینامیک AccountType (فاز ۱۰). */
  kindLabel: string;
  active: boolean;
  address: string;
  /** شهر — app/admin.js:82/92 */
  city: string;
  /** ایمیل — app/admin.js:92 */
  email: string;
  /** کد / شناسه ملی — app/admin.js:92 */
  nid: string;
  note: string;
  phones: AccountPhoneRow[];
  contactCount: number;
  leadCount: number;
  /** تعداد سفارش‌های این حساب — admin.js:87 (os.length) */
  orderCount: number;
  /** مجموع ارزش سفارش‌ها به ریال — admin.js:87 (tot). فقط نقش‌های money.view. */
  purchaseTotal?: number;
  /** مانده بدهی به ریال — admin.js:87 (bal = max(0, total − paid)) */
  balance?: number;
  createdAt: number;
};

/** حساب کامل با مخاطبین. */
export type AccountDetail = AccountListItem & {
  contacts: AccountContactRow[];
};

/** خروجی لیست با صفحه‌بندی. */
export type AccountListResult = {
  items: AccountListItem[];
  total: number;
  page: number;
  pageSize: number;
};
