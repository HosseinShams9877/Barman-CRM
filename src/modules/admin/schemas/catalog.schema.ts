/**
 * اسکیماهای Zod کاتالوگ محصول/ماده/فرمول — PHASE_07 §۵.
 *
 * قوانین کسب‌وکار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - کد محصول/ماده اجباری، uppercase و یکتا است (admin.js:41-43، admin.js:61-62).
 *  - قیمت محصول باید مثبت باشد (admin.js:42: `!(price > 0)` → رد).
 *  - قیمت ماده می‌تواند صفر باشد (admin.js:64 — فقط کد و نام اجباری است).
 *  - رنگ‌ها با ویرگول جدا می‌شوند و موارد خالی حذف می‌شوند (admin.js:46).
 *  - زمان تولید پیش‌فرض ۲ روز است (admin.js:38/47).
 *  - محصول `agency` می‌تواند تأمین‌کننده داشته باشد (admin.js:39).
 *
 * پیام‌های فارسی با faErrorMap (CD-40 — ادامه CD-28).
 */
import { z } from "zod";
import { moneySchema, positiveIntSchema } from "@core/validation";
import { toEnDigits } from "@core/formatting";
import { PRODUCT_LINES } from "../constants/units";

/** کد محصول — uppercase در Demo (admin.js:41: `X.toEn(...).toUpperCase()`). */
export const productCodeSchema = z
  .string()
  .trim()
  .min(1, "کد محصول را وارد کنید.")
  .max(32)
  .transform((c) => toEnDigits(c).toUpperCase());

/** کد ماده اولیه — همان قانون (admin.js:61). */
export const materialCodeSchema = productCodeSchema;

/** فهرست رنگ‌ها — هر مورد با ویرگول فارسی/انگلیسی جدا (admin.js:46). */
export const colorsInputSchema = z
  .string()
  .max(512)
  .default("")
  .transform((s) =>
    s
      .split(/[،,]/)
      .map((x) => x.trim())
      .filter(Boolean),
  );

const fieldId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const productFieldDefinitions = z.array(z.object({
  id: fieldId,
  title: z.string().trim().min(1).max(80),
  kind: z.enum(["text", "number", "choice"]),
  line: z.enum(["all", ...PRODUCT_LINES]),
  choices: z.array(z.string().trim().min(1).max(192)).max(80).default([]),
})).max(80);
export const productCustomFields = z.record(fieldId, z.string().trim().max(512));
export const productVariants = z.array(z.object({
  id: fieldId.optional(),
  name: z.string().optional(),
  color: z.string().optional(),
  model: z.string().optional(),
  code: z.string().optional(),
  unit: z.string().optional(),
  price: moneySchema.nullish(),
})).max(200);
export type ProductFieldDefinition = z.infer<typeof productFieldDefinitions>[number];
export type ProductVariant = z.infer<typeof productVariants>[number];

/** ایجاد/ویرایش محصول — فیلدهای دقیق دیالوگ Demo (admin.js:31-48). */
export const productSaveSchema = z.object({
  code: productCodeSchema,
  name: z.string().trim().min(1, "نام محصول را وارد کنید.").max(192),
  line: z.enum(PRODUCT_LINES),
  category: z.string().trim().max(96).default(""),
  unit: z.string().trim().min(1).max(32),
  price: positiveIntSchema.max(2_147_483_647, "قیمت از ظرفیت ذخیره‌سازی بیشتر است."),
  colors: colorsInputSchema,
  days: z.number().int().nonnegative().max(365).default(2),
  supplierId: z.string().min(1).max(64).nullable().optional(),
  active: z.boolean().default(true),
  brand: z.string().trim().max(192).optional(),
  specs: z.string().trim().max(2048).optional(),
  customFields: productCustomFields.optional(),
  rev: z.number().int().nonnegative().optional(),
});

export type ProductSaveInput = z.infer<typeof productSaveSchema>;

/** ایجاد/ویرایش ماده اولیه — فیلدهای دیالوگ Demo (admin.js:58-65). */
export const materialSaveSchema = z.object({
  code: materialCodeSchema,
  name: z.string().trim().min(1, "نام ماده را وارد کنید.").max(192),
  unit: z.string().trim().min(1).max(32),
  price: moneySchema.max(2_147_483_647),
  min: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER).default(0),
  rev: z.number().int().nonnegative().optional(),
});

export type MaterialSaveInput = z.infer<typeof materialSaveSchema>;

const formulaQuantity = z.number().positive("مقدار مصرف باید بزرگتر از صفر باشد.");

/** ذخیرهٔ کامل فرمول تولید با کنترل نسخه و واحد ورودی. */
export const bomSaveSchema = z
  .object({
    version: z.number().int().positive().optional(),
    items: z
      .array(
        z.object({ materialId: z.string().min(1).max(64) }).and(z.union([
          z.object({ inputQty: formulaQuantity, inputUnit: z.string().min(1).max(32) }),
          z.object({ qty: formulaQuantity }),
        ])),
      )
      .min(1, "مواد بدون تکرار و مقدار مثبت را وارد کنید.")
      .max(64),
  })
  .superRefine((val, ctx) => {
    // ماده تکراری در یک فرمول مجاز نیست (فاز ۱۰ — پیام فارسی).
    const seen = new Set<string>();
    val.items.forEach((it, i) => {
      if (seen.has(it.materialId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", i, "materialId"],
          message: "این ماده قبلاً در فرمول اضافه شده است.",
        });
      }
      seen.add(it.materialId);
    });
  });

export type BomSaveInput = z.infer<typeof bomSaveSchema>;
