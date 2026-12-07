/**
 * انواع قرارداد خرید — مشترک بین سرویس، API و کلاینت (CD-02 / PHASE_06 §۶).
 *
 * قرارداد تاریخ (CD-06 / CD-07):
 *  - `chequeDue`: تاریخ خالص شمسی `YYYY/MM/DD` با ارقام ASCII.
 *  - `createdAt`/`updatedAt`/`at`: لحظه زمان به‌صورت UTC ms.
 *
 * نقش‌های بدون `money.view` نسخه‌های بدون فیلد پولی دریافت می‌کنند
 * (R-32/noMoney — فیلتر سمت سرور، طبق رسم فاز ۴/۵).
 */
import type { BuyKind, BuyStatus, ChequeStatus } from "../constants";

// --- اقلام -------------------------------------------------------------

/**
 * قلم خرید — نسخه کامل (با فیلدهای پولی).
 *
 * `kind = "raw"` → `materialId` پر است؛ `kind = "agency"` → `productId`.
 * دقیقاً یکی از آن‌ها مقدار دارد (app/buy.js:91).
 */
export type BuyItemRow = {
  id: string;
  /** ماده خام — فقط برای kind = "raw" */
  materialId: string | null;
  /** نام ماده خام — سرویس از کاتالوگ پر می‌کند. */
  materialName: string | null;
  /** کد ماده (مثلاً RM-101). */
  materialCode: string | null;
  /** محصول نمایندگی — فقط برای kind = "agency" */
  productId: string | null;
  /** نام محصول — سرویس از کاتالوگ پر می‌کند. */
  productName: string | null;
  /** کد محصول (مثلاً BR-101). */
  productCode: string | null;
  /** واحد شمارش (مثلاً «کیلو» یا «مترمربع»). */
  unit: string;
  qty: number;
  /** قیمت واحد به ریال — عدد صحیح (CD-13). */
  price: number;
  salePrice?: number | null;
};

/** قلم خرید — نسخه noMoney (بدون قیمت). */
export type BuyItemRowNoMoney = Omit<BuyItemRow, "price" | "salePrice">;

export type PurchasePaymentTerm = {
  kind: "cash" | "cheque" | "delivery" | "credit";
  amount: number;
  due: string | null;
  note: string;
};

export type BuySideCost = {
  title: string;
  amount: number;
};

export type BuySideCostNoMoney = Omit<BuySideCost, "amount">;

export type BuyPaymentRow = {
  id: string;
  kind: "cash" | "transfer";
  amount: number;
  date: string;
  bank: string;
  reference: string;
  note: string;
  void: boolean;
  byName: string | null;
  createdAt: number;
};

export type BuyPaymentRowNoMoney = Omit<BuyPaymentRow, "amount">;

// --- چک‌ها --------------------------------------------------------------

export type BuyChequeRow = {
  id: string;
  /** مبلغ به ریال — عدد صحیح. */
  amount: number;
  /** سررسید — `YYYY/MM/DD` ارقام ASCII. */
  due: string;
  /** شماره صیادی (اختیاری). */
  sayad: string | null;
  /** بانک صادرکننده چک (Demo: app/buy.js:231) */
  bank: string;
  status: ChequeStatus;
};

/** چک خرید — نسخه noMoney (فقط سررسید و وضعیت). */
export type BuyChequeRowNoMoney = Omit<BuyChequeRow, "amount">;

// --- تاریخچه وضعیت ------------------------------------------------------

export type BuyStatusLogRow = {
  id: string;
  fromStatus: BuyStatus | null;
  toStatus: BuyStatus;
  /** لحظه انتقال — UTC ms. */
  at: number;
  byName: string | null;
  /** یادداشت انتقال — متن ورودی log خرید در Demo (app/fin-core.js:35). */
  note: string | null;
};

// --- ردیف لیست -----------------------------------------------------------

/** نتیجه محاسبه خرید — محاسبه‌شده، نه ذخیره‌شده (CD-29). */
export type BuyCalc = {
  /** مبلغ کل خرید — مجموع qty × price اقلام (برابر با buys.total). */
  total: number;
  itemsTotal?: number;
  sideCostsTotal?: number;
  /** جمع مبالغ چک‌های ثبت‌شده. */
  paid: number;
  /**بدهی باقی‌مانده — max(0, total − paid) (fin-core.js:24). */
  due: number;
};

/** ردیف لیست خرید — نسخه کامل. */
export type BuyListItem = {
  invoiceNumber?: string;
  chequeCount?: number;
  paymentCount?: number;
  id: string;
  status: BuyStatus;
  supplierId: string | null;
  supplierName: string | null;
  /** نوع خرید: "raw" (مواد اولیه) | "agency" (کالای نمایندگی) — app/buy.js:13 */
  kind: BuyKind;
  /** تعداد اقلام — فیلد غیرپولی. */
  itemCount: number;
  createdByName: string | null;
  /** تاریخ ایجاد — `YYYY/MM/DD` ارقام ASCII. */
  createdAt: string;
  calc: BuyCalc;
  rev: number;
  purchaseDate?: string;
  archivedAt?: number;
  editorDraft?: true;
  intakeDiscrepancy?: true;
};

/** ردیف لیست خرید — نسخه noMoney (بدون calc). */
export type BuyListItemNoMoney = Omit<BuyListItem, "calc">;

// --- جزئیات --------------------------------------------------------------

/** جزئیات خرید — نسخه کامل. */
export type BuyDetail = {
  invoiceNumber?: string;
  id: string;
  status: BuyStatus;
  supplierId: string | null;
  supplierName: string | null;
  /** نوع خرید: "raw" (مواد اولیه) | "agency" (کالای نمایندگی) — app/buy.js:13 */
  kind: BuyKind;
  note: string | null;
  createdByName: string | null;
  /** تاریخ ایجاد — `YYYY/MM/DD` ارقام ASCII. */
  createdAt: string;
  updatedAt: number;
  rev: number;
  purchaseDate?: string;
  deliveryDue?: string;
  archivedAt?: number;
  editorDraft?: true;
  intakeDiscrepancy?: true;
  receivedByLine?: Record<string, number>;
  lastReceiptAt?: number;
  paymentPlan?: PurchasePaymentTerm[];
  draft?: import("../schemas/buy.schema").PurchaseDraft;
  items: BuyItemRow[];
  sideCosts: BuySideCost[];
  payments: BuyPaymentRow[];
  cheques: BuyChequeRow[];
  statusLog: BuyStatusLogRow[];
  calc: BuyCalc;
};

/** جزئیات خرید — نسخه noMoney. */
export type BuyDetailNoMoney = Omit<
  BuyDetail,
  "calc" | "items" | "sideCosts" | "payments" | "cheques" | "paymentPlan" | "draft"
> & {
  items: BuyItemRowNoMoney[];
  sideCosts: BuySideCostNoMoney[];
  payments: BuyPaymentRowNoMoney[];
  cheques: BuyChequeRowNoMoney[];
};

// --- پارامترها و نتیجه لیست ----------------------------------------------

export type BuyListParams = {
  archive?: "active" | "archived";
  status: BuyStatus | null;
  /** فیلتر نوع خرید (app/buy.js:40 — MY_KIND) — null = همه. */
  kind?: BuyKind | null;
  supplierId: string | null;
  q: string;
  page: number;
  pageSize: number;
};

export type BuyListResult = {
  items: BuyListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type BuyListResultNoMoney = {
  items: BuyListItemNoMoney[];
  total: number;
  page: number;
  pageSize: number;
};
