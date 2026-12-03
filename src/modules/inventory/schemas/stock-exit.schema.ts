import { z } from "zod";
import { jalaliDateSchema } from "@core/validation";

export const stockExitWarehouseSchema = z.enum(["raw", "depot"]);
export const rawExitReasons = ["قرض", "نمونه", "مصرف موردی", "سایر"] as const;
const text = (length: number) => z.string().trim().min(1).max(length);
const note = z.string().trim().max(500).default("");
const version = z.number().int().nonnegative();
const quantity = z.number().positive().max(1_000_000).refine(
  (qty) => Math.abs(qty * 1000 - Math.round(qty * 1000)) < 0.000001,
  "مقدار خروج حداکثر سه رقم اعشار دارد.",
);

const draft = z.object({
  warehouse: stockExitWarehouseSchema,
  recipient: text(120),
  reason: text(120),
  note,
  lines: z.array(z.object({ itemId: text(64), qty: quantity })).min(1).max(50),
});

export const createStockExitSchema = draft.superRefine((input, ctx) => {
  if (input.warehouse !== "raw") return;
  if (input.lines.length !== 1) ctx.addIssue({ code: "custom", path: ["lines"], message: "یک ماده اولیه انتخاب کنید." });
  if (!rawExitReasons.some((reason) => reason === input.reason)) {
    ctx.addIssue({ code: "custom", path: ["reason"], message: "دلیل خروج را انتخاب کنید." });
  }
});

export const changeStockExitSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("resubmit"), version, draft: createStockExitSchema }),
  z.object({ action: z.literal("approve"), version, prices: z.array(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable()).min(1).max(50) }),
  z.object({ action: z.literal("return"), version, feedback: text(500) }),
  z.object({ action: z.literal("deliver"), version, date: jalaliDateSchema, deliveredTo: z.string().trim().max(120).default(""), note }),
  z.object({ action: z.literal("cancel"), version }),
]);

export type StockExitWarehouse = z.infer<typeof stockExitWarehouseSchema>;
export type CreateStockExit = z.infer<typeof createStockExitSchema>;
export type ChangeStockExit = z.infer<typeof changeStockExitSchema>;
