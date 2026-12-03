import { z } from "zod";
import { toEnDigits } from "@core/formatting";

export const documentKinds = ["PF", "sale", "rawPurchase", "agencyPurchase", "AC", "supplier", "agency"] as const;
export type DocumentKind = typeof documentKinds[number];
export const documentKindLabels: Record<DocumentKind, string> = {
  PF: "پیش‌فاکتور", sale: "فاکتور قطعی فروش", rawPurchase: "خرید مواد اولیه",
  agencyPurchase: "خرید کالای نمایندگی", AC: "کد مشتری", supplier: "کد تأمین‌کننده", agency: "کد نمایندگی",
};
const digitValue = (value: unknown) => typeof value === "string" ? Number(toEnDigits(value.trim())) : value;
const rule = z.object({
  prefix: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z_-]{0,11}$/, "پیشوند را با حروف انگلیسی وارد کنید."),
  start: z.preprocess(digitValue, z.number().int().min(1).max(999_999_999)),
  width: z.preprocess(digitValue, z.number().int().min(1).max(9)),
});
export const documentRulesSchema = z.record(z.enum(documentKinds), rule).refine(
  (rules) => new Set(Object.values(rules).map((entry) => entry.prefix)).size === documentKinds.length,
  "برای هر نوع سند یک پیشوند متفاوت وارد کنید.",
);
export type DocumentRules = z.infer<typeof documentRulesSchema>;
export const defaultDocumentRules: DocumentRules = {
  PF: { prefix: "P", start: 1, width: 2 }, sale: { prefix: "V", start: 1, width: 2 },
  rawPurchase: { prefix: "F", start: 1, width: 2 }, agencyPurchase: { prefix: "AP", start: 1, width: 2 },
  AC: { prefix: "C", start: 1, width: 2 }, supplier: { prefix: "S", start: 1, width: 2 }, agency: { prefix: "A", start: 1, width: 2 },
};
