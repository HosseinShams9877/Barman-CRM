import { z } from "zod";
import { parseFaNumber, parseTomanInputToRial } from "@core/formatting";

const requiredName = z.string().trim().min(1, "نام مشتری و مخاطب اصلی را وارد کنید.").max(192);

export const salesLeadActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("opportunity"),
    name: requiredName,
    kind: z.enum(["person", "company"]),
    contact: requiredName,
    role: z.string().trim().min(1).max(80),
    city: z.string().trim().max(160),
    project: z.string().trim().max(160),
    interest: z.array(z.string().min(1).max(64)).max(200),
    area: z.string().trim().max(32).transform((value) => value ? parseFaNumber(value) : 0)
      .pipe(z.number().nonnegative("متراژ تقریبی معتبر نیست.")),
    value: z.string().trim().max(32).transform((value) => value ? parseTomanInputToRial(value) : 0)
      .pipe(z.number().int().min(0).max(2_147_483_647, "ارزش تخمینی بیشتر از حد مجاز است.")),
    prob: z.enum(["10", "30", "50", "70", "90"]).transform(Number),
  }),
  z.object({
    action: z.literal("lost"),
    reason: z.string().trim().min(1, "دلیل را انتخاب کنید.").max(192),
    note: z.string().trim().max(2048),
  }),
]);

export type SalesLeadAction = z.output<typeof salesLeadActionSchema>;
export type SalesLeadActionInput = z.input<typeof salesLeadActionSchema>;
