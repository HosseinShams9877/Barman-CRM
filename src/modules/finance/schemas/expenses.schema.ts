import { z } from "zod";
import { jalaliDateSchema } from "@core/validation";
export const expenseCategories = ["آب، برق و گاز", "ارتباطات", "اجاره", "تعمیر و نگهداری", "ملزومات", "سایر"] as const;
export const expenseMethods = { cash: "نقد", card: "کارت", transfer: "واریز" } as const;
export const receiptTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const pettyFunds = { office: { name: "تنخواه اداری", manager: "علی رضایی" }, workshop: { name: "تنخواه کارگاه", manager: "مهدی احمدی" } } as const;
const money = z.number().int().nonnegative().max(2147483647);
export const expenseSchema = z.object({
  title: z.string().trim().min(1).max(140),
  category: z.enum(expenseCategories),
  date: jalaliDateSchema,
  amount: z.coerce.number().pipe(money.min(1)),
  method: z.enum(["cash", "card", "transfer"]),
  reference: z.string().trim().max(120).default(""),
  note: z.string().trim().max(1000).default(""),
});
export const expenseFilterSchema = z.object({
  from: jalaliDateSchema.optional(), to: jalaliDateSchema.optional(),
  category: z.enum(expenseCategories).optional(), q: z.string().trim().max(140).default(""),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
export const pettyChargeSchema = z.object({
  fund: z.enum(["office", "workshop"]), previousId: z.string().max(64).nullable(), actual: money, topup: money.min(1),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type ExpenseFilters = z.infer<typeof expenseFilterSchema>;
export type PettyChargeInput = z.infer<typeof pettyChargeSchema>;
export type ExpenseRow = ExpenseInput & { id: string; receiptName: string | null };
export type PettyRow = {
  id: string; fund: keyof typeof pettyFunds; previousId: string | null; previousBalance: number;
  actual: number; topup: number; expense: number; balance: number; date: string;
};
