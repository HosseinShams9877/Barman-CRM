import { z } from "zod";
import { jalaliDateSchema } from "@core/validation";

export const panelReportSchema = z.discriminatedUnion("view", [
  z.object({ view: z.literal("lead-team"), line: z.enum(["prod", "agency"]).optional() }),
  z.object({ view: z.literal("followup") }),
  z.object({ view: z.literal("profit"), from: jalaliDateSchema, to: jalaliDateSchema }).refine(({ from, to }) => from <= to, {
    path: ["to"], message: "تاریخ شروع و پایان معتبر را به‌ترتیب انتخاب کنید.",
  }),
]);
