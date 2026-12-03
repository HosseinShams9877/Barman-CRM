import { z } from "zod";
import { jalaliDateSchema } from "@core/validation";
import { payModeSchema } from "@modules/admin/schemas/staff.schema";

const id = z.string().min(1).max(64);
const version = z.number().int().nonnegative();
const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const note = z.string().trim().max(500).default("");
export const payrollBenefitsSchema = z.array(z.object({ title: z.string().trim().min(1).max(100), amount })).max(30);
const calculation = z.object({
  mode: payModeSchema,
  base: amount,
  work: z.number().positive().max(100_000).nullable(),
  rate: amount.nullable(),
  benefits: payrollBenefitsSchema,
  deduction: amount,
  note,
});
const create = calculation.extend({
  action: z.literal("create"), staffId: id, start: jalaliDateSchema, end: jalaliDateSchema, confirmOverlap: z.boolean().default(false),
});
const correct = calculation.extend({
  action: z.literal("correct"), id, version, reason: z.string().trim().min(1).max(500),
});
const payment = z.object({
  action: z.literal("pay"), id, version,
  cash: amount.max(2147483647),
  cashReference: z.string().trim().max(120).default(""),
  cheques: z.array(z.object({
    amount: amount.min(1).max(2147483647), due: jalaliDateSchema, reference: z.string().trim().max(120).default(""),
  })).max(6),
});
const clear = z.object({ action: z.literal("clear"), id, version, paymentId: id, date: jalaliDateSchema });

export const payrollCommandSchema = z.discriminatedUnion("action", [create, correct, payment, clear]);
export type PayrollCommand = z.infer<typeof payrollCommandSchema>;
