import { z } from "zod";
import { jalaliDateSchema } from "@core/validation";
import { toEnDigits } from "@core/formatting";

export const accountingDirection = z.enum(["rec", "pay"]);
const required = z.string().trim().min(1, { message: "این فیلد الزامی است." }).max(128);
const chequeFields = z.object({
  sayad: z.string().trim().transform(toEnDigits).refine((value) => /^\d{16}$/.test(value), {
    message: "شناسه صیادی باید ۱۶ رقم باشد.",
  }),
  bank: required,
  serial: required,
  issuer: required,
  beneficiary: required,
  handAt: jalaliDateSchema.nullable(),
  note: z.string().trim().max(500),
});
const base = z.object({
  key: z.string().min(1).max(256),
  direction: accountingDirection,
  revision: z.number().int().nonnegative(),
  amount: z.number().positive(),
  due: jalaliDateSchema.nullable(),
});
export const accountingChequeCommand = z.discriminatedUnion("action", [
  base.extend({ action: z.literal("save"), details: chequeFields }),
  base.extend({ action: z.literal("register") }),
]);
export type AccountingChequeCommand = z.output<typeof accountingChequeCommand>;
