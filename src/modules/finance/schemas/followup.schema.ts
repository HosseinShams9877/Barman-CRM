import { z } from "zod";
import { jalaliDateSchema } from "@core/validation";
import { isValidIranPhone, normalizePhone } from "@core/formatting";

export const financeChannels = {
  phone: "تماس تلفنی", message: "پیام‌رسان", sms: "پیامک", inPerson: "حضوری", email: "ایمیل", other: "سایر",
};
export const financeResults = {
  promise: "قول پرداخت", delay: "درخواست مهلت", missed: "تماس بی‌پاسخ", refused: "عدم پرداخت", declared: "اعلام پرداخت",
};
export const financeHistoryKey = z.object({ orderId: z.string().min(1).max(64), receivableId: z.string().min(1).max(64) });
export const financeFollowupSchema = financeHistoryKey.extend({
  channel: z.enum(["phone", "message", "sms", "inPerson", "email", "other"]),
  result: z.enum(["promise", "delay", "missed", "refused", "declared"]), note: z.string().trim().max(1000).default(""),
  contactId: z.string().min(1).max(64).optional(),
  newContact: z.object({
    name: z.string().trim().min(1, "نام مخاطب را وارد کنید.").max(100),
    role: z.string().trim().min(1, "سمت مخاطب را وارد کنید.").max(80),
    phone: z.string().trim().max(24).transform(normalizePhone).refine(isValidIranPhone, "شماره تماس معتبر وارد کنید."),
  }).optional(),
  promiseAt: jalaliDateSchema.optional(), nextAt: jalaliDateSchema.optional(),
}).superRefine((value, errors) => {
  if (value.result === "promise" && !value.promiseAt) errors.addIssue({ code: "custom", path: ["promiseAt"], message: "تاریخ وعده واریز را انتخاب کنید." });
  if (value.result === "delay" && !value.nextAt) errors.addIssue({ code: "custom", path: ["nextAt"], message: "تاریخ پیگیری بعدی را انتخاب کنید." });
  if (value.result === "refused" && !value.note) errors.addIssue({ code: "custom", path: ["note"], message: "توضیح پاسخ مشتری را وارد کنید." });
  if ((!value.contactId && !value.newContact && value.result !== "missed") || (value.contactId && value.newContact)) {
    errors.addIssue({ code: "custom", path: ["contactId"], message: "مخاطب گفت‌وگو را انتخاب کنید یا مخاطب جدید اضافه کنید." });
  }
});
export type FinanceFollowupInput = z.input<typeof financeFollowupSchema>;
