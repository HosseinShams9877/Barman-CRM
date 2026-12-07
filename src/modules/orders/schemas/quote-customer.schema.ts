import { z } from "zod";
import { isValidIranPhone, normalizePhone } from "@core/formatting";

export const quoteCustomerSchema = z.object({
  name: z.string().trim().min(1, "نام را بنویسید").max(192),
  kind: z.enum(["person", "company"]),
  phone: z.string().trim().max(32).transform(normalizePhone).refine(isValidIranPhone, "شماره را کامل و درست وارد کنید (مثلاً ۰۹۱۲۱۲۳۴۵۶۷)."),
  source: z.string().trim().min(1, "منبع ورود را انتخاب کنید.").max(64),
  contact: z.string().trim().max(96).default(""),
  role: z.string().trim().max(96),
  city: z.string().trim().max(96).default(""),
  line: z.enum(["prod", "agency"]),
  orderId: z.string().trim().min(1).max(64).optional(),
}).superRefine(({ name, contact }, context) => {
  if (!contact && name.length > 96) context.addIssue({ code: "custom", path: ["contact"], message: "نام مخاطب را وارد کنید." });
});

export type QuoteCustomerInput = z.infer<typeof quoteCustomerSchema>;
export type QuoteCustomerOptions = { sources: readonly string[]; roles: readonly string[] };
export type QuoteCustomer = { id: string; name: string; leadId: string; contactId: string };
