import { z } from "zod";
import { stockExitWarehouseSchema } from "./stock-exit.schema";
export const intakeCategories = ["کسری", "اضافه", "کالای متفاوت", "مشخصات متفاوت", "آسیب‌دیدگی"] as const;
export const intakeSourceSchema = z.enum(["buy", "job", "handoff"]);
export const inspectionImageTypes = ["image/png", "image/jpeg", "image/webp"] as const;
export const inspectionImageLimit = 500 * 1024;
export const inspectionImageError = "عکس باید PNG، JPEG یا WebP و حداکثر ۵۰۰ کیلوبایت باشد.";
export const inspectionImageUrl = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const quantity = z.number().nonnegative().max(1_000_000).refine(
  (qty) => Math.abs(qty * 1000 - Math.round(qty * 1000)) < 0.000001, "مقدار حداکثر سه رقم اعشار دارد.",
);
const scope = z.object({
  warehouse: stockExitWarehouseSchema, source: intakeSourceSchema, id: z.string().min(1).max(64),
  version: z.number().int().nonnegative(),
});
export const intakeReportedLineSchema = z.object({
  lineId: z.string(), qty: quantity, expected: quantity,
  match: z.enum(["yes","item","unit"]), locationId: z.string().nullable(),
});
export const intakeReceiptLineSchema = z.object({
  lineId: z.string(), qty: quantity, locationName: z.string().nullable(),
});
export const intakeCommandSchema = z.discriminatedUnion("action", [
  scope.extend({ action: z.literal("inspect"), category: z.enum(intakeCategories).nullable(), note: z.string().trim().max(500),
    photo: z.string().max(4 * Math.ceil(inspectionImageLimit / 3) + 32, inspectionImageError).regex(inspectionImageUrl, inspectionImageError).optional(),
    lines: z.array(z.object({ lineId: z.string().min(1).max(80), qty: quantity, match: z.enum(["yes", "item", "unit"]),
      locationId: z.string().min(1).max(64).nullable() })).min(1).max(100) }),
  scope.extend({ action: z.literal("decide"), issueId: z.string().min(1).max(64), decision: z.enum(["keep", "close", "return", "reject"]),
    note: z.string().trim().max(500), allowed: z.array(z.object({ lineId: z.string(), qty: quantity })).max(100) }),
  scope.extend({ action: z.literal("receive"), issueId: z.string().min(1).max(64),
    places: z.record(z.string(), z.string().min(1).max(64)) }),
]);
export type IntakeSource = z.infer<typeof intakeSourceSchema>;
export type IntakeCommand = z.infer<typeof intakeCommandSchema>;
export type ReportedLine = z.infer<typeof intakeReportedLineSchema>;
export type ReceiptLine = z.infer<typeof intakeReceiptLineSchema>;
export type IntakeLine = { id: string; itemId: string; name: string; unit: string; qty: number; specs?: string };

export type IntakeVoucher = {
  id: string; reference: string; document: string; source: IntakeSource; warehouse: "raw" | "depot";
  party: string; at: number; closed: boolean; version: number; lines: (IntakeLine & { received: number; remaining: number })[];
  issues: { id: string; status: string; category: string; note: string; at: number; lines: ReportedLine[];
    allowed: { lineId: string; qty: number }[]; decision: string | null; decisionNote: string | null; hasPhoto: boolean }[];
  receipts: { id: string; at: number; lines: ReceiptLine[] }[];
};
