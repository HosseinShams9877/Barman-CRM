/**
 * اسکیمای اعتبارسنجی خرید — Zod با پیام فارسی (CD-28 / PHASE_06 §۶).
 *
 * قوانین (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - حداقل یک قلم لازم است (app/buy.js:۱۳۸ — فرم خرید بدون قلم معنی ندارد).
 *  - جمع اقلام باید با مبلغ خرید برابر باشد (app/buy.js:۱۳۸:
 *    «جمع برنامه پرداخت با جمع خرید برابر نیست» — همان مفهوم).
 *  - مبلغ price به ریال و عدد صحیح است (CD-13 — بدون اعشار).
 *  - ویرایش فقط در وضعیت req مجاز است (PHASE_06 §۷) — محدودیت
 *    وضعیت در سرویس بررسی می‌شود.
 */
import { z } from "zod";
import { idParamSchema, jalaliDateSchema, optionalTextSchema } from "@core/validation";
import { BUY_STATUSES, CHEQUE_STATUSES } from "../constants";
import { createBuyChequeSchema } from "./buy-cheque.schema";

/** مبلغ به ریال — عدد صحیح مثبت (CD-13). */
const priceInput = z
  .number({ message: "قیمت واحد الزامی است." })
  .int({ message: "قیمت واحد باید عدد صحیح باشد." })
  .positive({ message: "قیمت واحد باید بیشتر از صفر باشد." })
  .max(Number.MAX_SAFE_INTEGER, { message: "قیمت واحد بسیار بزرگ است." });

/** مقدار خرید — مثبت، با تلورانس گردسازی مواد (کیلو/مترمربع). */
const qtyInput = z
  .number({ message: "مقدار الزامی است." })
  .positive({ message: "مقدار باید بیشتر از صفر باشد." })
  .max(1_000_000, { message: "مقدار نمی‌تواند بیشتر از یک میلیون باشد." });

/** نوع خرید — app/buy.js:13/91: raw (مواد اولیه) | agency (کالای نمایندگی). */
export const buyKindSchema = z.enum(["raw", "agency"], {
  message: "نوع خرید نامعتبر است (مواد اولیه یا نمایندگی).",
});

/**
 * قلم خرید — polymorphic مطابق Demo (app/buy.js:91):
 * `kind = "raw"` → `materialId` (کاتالوگ مواد خام)؛
 * `kind = "agency"` → `productId` (محصول‌های نمایندگی).
 * دقیقاً یکی از دو فیلد باید پر باشد.
 */
export const buyItemSchema = z
  .object({
    /** شناسه ماده خام در کاتالوگ (cuid) — فقط kind = "raw" */
    materialId: z
      .string({ message: "قلم خرید الزامی است." })
      .min(1, { message: "قلم خرید الزامی است." })
      .max(64, { message: "شناسه قلم بسیار طولانی است." })
      .optional(),
    /** شناسه محصول نمایندگی — فقط kind = "agency" */
    productId: z
      .string({ message: "قلم خرید الزامی است." })
      .min(1, { message: "قلم خرید الزامی است." })
      .max(64, { message: "شناسه قلم بسیار طولانی است." })
      .optional(),
    qty: qtyInput,
    /** قیمت واحد — برای مواد اولیه اختیاری (سرور از آخرین قیمت خرید پر می‌کند). */
    price: priceInput.optional(),
    salePrice: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    const hasMaterial = typeof val.materialId === "string" && val.materialId.length > 0;
    const hasProduct = typeof val.productId === "string" && val.productId.length > 0;
    if (hasMaterial === hasProduct) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["materialId"],
        message: "هر قلم باید دقیقاً یک ماده اولیه یا یک محصول نمایندگی داشته باشد.",
      });
    }
  });

export type BuyItemInput = z.infer<typeof buyItemSchema>;

export const sideCostSchema = z.object({
  title: z.string().trim().min(1, { message: "عنوان هزینه جانبی الزامی است." }).max(96),
  amount: priceInput,
});

export type SideCostInput = z.infer<typeof sideCostSchema>;

export const purchaseTermSchema = z.object({
  kind: z.enum(["cash", "cheque", "delivery", "credit"]),
  amount: priceInput,
  due: jalaliDateSchema.nullable(),
  note: z.string().trim().max(500),
});
export const purchasePlanSchema = z.array(purchaseTermSchema).max(100);
const draftTiming = z.enum(["15d", "1m", "2m"]);
const draftAmount = z.string().max(64);
export const purchaseDraftSchema = z.object({
  lines: z.array(z.object({
    item: z.string().max(64),
    qty: draftAmount,
    price: draftAmount,
    salePrice: draftAmount,
  })).min(1).max(100),
  settings: z.object({
    preset: z.enum(["", "cash", "half", "three", "delivery"]),
    pre: z.union([z.number().int().min(0).max(100), z.literal("custom")]),
    rest: z.enum(["cheque", "delivery", "credit"]),
    count: z.number().int().min(1).max(6),
    first: draftTiming,
    gap: draftTiming,
  }),
  custom: draftAmount,
  manual: z.array(purchaseTermSchema.extend({ amount: draftAmount })).max(100).nullable(),
});

export type PurchaseDraft = z.infer<typeof purchaseDraftSchema>;

const purchaseDocumentFields = {
  purchaseDate: jalaliDateSchema.optional(),
  paymentPlan: purchasePlanSchema.optional(),
  draft: purchaseDraftSchema.optional(),
  submit: z.boolean().optional(),
};

/**
 * ثبت خرید — POST /api/buys.
 *
 * خرید با وضعیت `req` ساخته می‌شود (PHASE_06 §۶). حداقل یک قلم لازم است.
 * `supplierId` اختیاری است (Demo امکان خرید بدون تأمین‌کننده را می‌دهد).
 * `kind` نوع خرید را تعیین می‌کند (app/buy.js:91) — پیش‌فرض "raw".
 */
export const createBuySchema = z
  .object({
    ...purchaseDocumentFields,
    supplierId: z
      .string({ message: "شناسه تأمین‌کننده نامعتبر است." })
      .max(64, { message: "شناسه تأمین‌کننده بسیار طولانی است." })
      .optional(),
    kind: buyKindSchema.default("raw"),
    items: z
      .array(buyItemSchema)
      .max(100, { message: "نمی‌توان بیشتر از ۱۰۰ قلم در یک خرید ثبت کرد." }),
    sideCosts: z.array(sideCostSchema).max(30, { message: "حداکثر ۳۰ هزینه جانبی مجاز است." }).optional(),
    note: optionalTextSchema(500),
  })
  .superRefine((val, ctx) => {
    if (!val.items.length && (!val.draft || val.submit)) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "حداقل یک قلم خرید لازم است." });
    }
    if (val.draft && val.submit) {
      ctx.addIssue({ code: "custom", path: ["draft"], message: "اطلاعات خرید را کامل کنید." });
    }
    // اقلام باید با نوع خرید همخوانی داشته باشند (app/buy.js:91 —
    // فهرست اقلام بر اساس kind از materials یا products انتخاب می‌شود).
    for (let i = 0; i < val.items.length; i++) {
      const it = val.items[i];
      if (!it) continue;
      const hasMaterial = typeof it.materialId === "string" && it.materialId.length > 0;
      if (val.kind === "raw" && !hasMaterial) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "materialId"],
          message: "خرید مواد اولیه باید ماده اولیه داشته باشد.",
        });
      }
      if (val.kind === "agency" && hasMaterial) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "productId"],
          message: "خرید کالای نمایندگی باید محصول نمایندگی داشته باشد.",
        });
      }
      if (!(typeof it.price === "number" && it.price > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "price"],
          message: "قیمت واحد خرید الزامی است.",
        });
      }
    }
  });

export type CreateBuyInput = z.infer<typeof createBuySchema>;

/**
 * ویرایش خرید — PATCH /api/buys/[id].
 *
 * فقط در وضعیت `req` مجاز است (PHASE_06 §۷). همه فیلدها اختیاری‌اند؛
 * محدودیت وضعیت در سرویس بررسی می‌شود.
 */
export const updateBuySchema = z
  .object({
    ...purchaseDocumentFields,
    // null = جداسازی تأمین‌کننده (schema Buy: supplierId nullable — disconnected)
    supplierId: z
      .string({ message: "شناسه تأمین‌کننده نامعتبر است." })
      .max(64, { message: "شناسه تأمین‌کننده بسیار طولانی است." })
      .nullish(),
    kind: buyKindSchema.optional(),
    items: z
      .array(buyItemSchema)
      .max(100, { message: "نمی‌توان بیشتر از ۱۰۰ قلم در یک خرید ثبت کرد." })
      .optional(),
    sideCosts: z.array(sideCostSchema).max(30, { message: "حداکثر ۳۰ هزینه جانبی مجاز است." }).optional(),
    note: z.string().trim().max(500, { message: "یادداشت نمی‌تواند بیشتر از ۵۰۰ نویسه باشد." }).optional(),
    /** همزمانی خوش‌بینانه (R-06 / PHASE_06 §۳) — الزامی */
    rev: z.number().int().nonnegative({ message: "شماره بازنگری نامعتبر است." }),
  })
  .superRefine((val, ctx) => {
    if (val.items?.length === 0 && (!val.draft || val.submit)) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "حداقل یک قلم خرید لازم است." });
    }
    if (val.draft && val.submit) {
      ctx.addIssue({ code: "custom", path: ["draft"], message: "اطلاعات خرید را کامل کنید." });
    }
    if (!val.items) return;
    for (let i = 0; i < val.items.length; i++) {
      const it = val.items[i];
      if (!it) continue;
      const hasMaterial = typeof it.materialId === "string" && it.materialId.length > 0;
      if (val.kind === "raw" && !hasMaterial) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "materialId"],
          message: "خرید مواد اولیه باید ماده اولیه داشته باشد.",
        });
      }
      if (val.kind === "agency" && hasMaterial) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "productId"],
          message: "خرید کالای نمایندگی باید محصول نمایندگی داشته باشد.",
        });
      }
      if (val.kind && !(typeof it.price === "number" && it.price > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "price"],
          message: "قیمت واحد خرید الزامی است.",
        });
      }
    }
  });

export type UpdateBuyInput = z.infer<typeof updateBuySchema>;

/** پارامترهای query لیست خریدها — GET /api/buys. */
export const buyListQuerySchema = z.object({
  archive: z.enum(["active", "archived"]).optional(),
  status: z.enum(BUY_STATUSES, { message: "وضعیت خرید نامعتبر است." }).optional(),
  /** فیلتر نوع خرید — app/buy.js:40 (MY_KIND: production → raw، depot → agency) */
  kind: buyKindSchema.optional(),
  supplierId: z
    .string({ message: "شناسه تأمین‌کننده نامعتبر است." })
    .max(64)
    .optional(),
  q: z.string().trim().optional().default(""),
  page: z.coerce.number().int().positive({ message: "صفحه نامعتبر است." }).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .positive({ message: "اندازه صفحه نامعتبر است." })
    .max(200, { message: "اندازه صفحه نمی‌تواند بیشتر از ۲۰۰ باشد." })
    .default(50),
});

export type BuyListQuery = z.infer<typeof buyListQuerySchema>;

/** پارامتر `id` مسیر. */
export const buyIdParamSchema = idParamSchema;

/**
 * تبدیل وضعیت — PATCH انتقال وضعیت مجاز نیست؛ انتقال‌ها از طریق
 * routeهای اختصاصی (approve / finance / receive) انجام می‌شوند (PHASE_06 §۷).
 * این اسکیما فقط برای سادگی آزمون‌های ماشین حالت در سرویس استفاده می‌شود.
 */
export const buyTransitionSchema = z.object({
  to: z.enum(BUY_STATUSES, { message: "وضعیت مقصد نامعتبر است." }),
});

export type BuyTransitionInput = z.infer<typeof buyTransitionSchema>;

/**
 * تأیید مدیر خرید — POST /api/buys/[id]/approve (PHASE_06 §۷).
 *
 * `rev` برای تشخیص تداخل همزمان الزامی است (R-06 / PHASE_06 §۳.۲).
 * گذار مجاز فقط `req → ok` است — در سرویس بررسی می‌شود.
 */
export const approveBuySchema = z.object({
  rev: z
    .number({ message: "شماره بازنگری الزامی است." })
    .int({ message: "شماره بازنگری باید عدد صحیح باشد." })
    .nonnegative({ message: "شماره بازنگری نامعتبر است." }),
});

export type ApproveBuyInput = z.infer<typeof approveBuySchema>;

/**
 * تأیید مالی + ثبت چک‌های صادره — POST /api/buys/[id]/finance.
 *
 * چک‌ها با وضعیت `issued` ثبت می‌شوند (app/buy.js:231). جمع مبالغ چک‌ها
 * نباید از مبلغ کل خرید بیشتر باشد (PHASE_06 §۱۲ — مفهوم app/buy.js:138).
 * بردن بدون چک هم مجاز است (خرید نقدی/پرداخت در محل — Demo پرداخت‌ها را
 * بعداً هم می‌تواند ثبت کند، ولی در این فاز چک فقط اینجا ثبت می‌شود).
 */
export const buyPaymentSchema = z.object({
  kind: z.enum(["cash", "transfer"]),
  planIndex: z.int().nonnegative("ردیف واریز در برنامهٔ پرداخت پیدا نشد.").optional(),
  amount: z.int32().positive("مبلغ واریز باید بیشتر از صفر باشد."),
  date: jalaliDateSchema,
  bank: z.string().trim().max(64).default(""),
  reference: z.string().trim().max(128).default(""),
  note: z.string().trim().max(500).default(""),
});

export const financeBuySchema = z.object({
  payments: z.array(buyPaymentSchema).max(30).optional(),
  cheques: z.array(createBuyChequeSchema).optional(),
  rev: z
    .number({ message: "شماره بازنگری الزامی است." })
    .int({ message: "شماره بازنگری باید عدد صحیح باشد." })
    .nonnegative({ message: "شماره بازنگری نامعتبر است." }),
});

export type FinanceBuyInput = z.infer<typeof financeBuySchema>;

export const returnBuySchema = z.object({
  reason: z.string().trim().min(1, { message: "دلیل برگشت به مدیریت الزامی است." }).max(500),
  rev: z.number().int().nonnegative(),
});

export type ReturnBuyInput = z.infer<typeof returnBuySchema>;

/**
 * رسید انبار — POST /api/buys/[id]/receive (PHASE_06 §۷).
 *
 * مقدارهای ورودی از اقلام خرید خوانده می‌شوند (app/fin-core.js:43 —
 * `lines.forEach` با همان qty اقلام). بدنه فقط `rev` دارد.
 */
export const receiveBuySchema = z.object({
  rev: z
    .number({ message: "شماره بازنگری الزامی است." })
    .int({ message: "شماره بازنگری باید عدد صحیح باشد." })
    .nonnegative({ message: "شماره بازنگری نامعتبر است." }),
});

export type ReceiveBuyInput = z.infer<typeof receiveBuySchema>;

/** وضعیت چک — PATCH /api/buys/[id]/cheques/[cid]. */
export const chequeStatusSchema = z.object({
  status: z.enum(CHEQUE_STATUSES, { message: "وضعیت چک نامعتبر است." }),
});

export type ChequeStatusInput = z.infer<typeof chequeStatusSchema>;
