import { z } from "zod";
export const depotLocationSchema = z.object({
  name: z.string().trim().min(1, "نام جایگاه را وارد کنید.").max(100),
  note: z.string().trim().max(500).default(""),
  disabled: z.boolean().default(false),
});
export const depotLocationCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), id: z.string().min(1).max(64), version: z.number().int().nonnegative(), input: depotLocationSchema }),
  z.object({ action: z.literal("delete"), id: z.string().min(1).max(64), version: z.number().int().nonnegative() }),
]);
export type DepotLocationInput = z.infer<typeof depotLocationSchema>;
export type DepotLocationCommand = z.infer<typeof depotLocationCommandSchema>;
export type DepotLocationRow = { id: string; name: string; note: string; disabled: boolean; version: number };
