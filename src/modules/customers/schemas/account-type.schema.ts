/**
 * اسکیماهای انواع حساب — قابل مدیریت توسط ادمین (فاز ۱۰).
 *
 * کلید نوع در `Account.kind` ذخیره می‌شود و باید پایدار بماند؛ برچسب
 * فارسی قابل ویرایش است. نوع `unknown` سیستمی است (سرنخ بدون حساب —
 * app/lead-core.js:57) و requiresName آن همیشه false می‌ماند.
 */
import { z } from "zod";

/** کلید نوع — حروف کوچک لاتین/رقم/خط تیره (پایدار در Account.kind). */
export const accountTypeKeySchema = z
  .string({ message: "کلید نوع الزامی است." })
  .trim()
  .min(1, "کلید نوع الزامی است.")
  .max(32, "کلید نوع حداکثر ۳۲ نویسه است.")
  .regex(/^[a-z0-9_-]+$/, "کلید فقط می‌تواند شامل حروف کوچک انگلیسی، رقم، «_» و «-» باشد.");

/** ایجاد نوع حساب. */
export const createAccountTypeSchema = z.object({
  key: accountTypeKeySchema.optional(),
  label: z.string({ message: "برچسب نوع الزامی است." }).trim().min(1, "برچسب نوع الزامی است.").max(64),
  requiresName: z.boolean().default(true),
  sort: z.number().int().min(0).max(999).optional(),
});

export type CreateAccountTypeInput = z.infer<typeof createAccountTypeSchema>;

/** ویرایش نوع حساب — کلید تغییر نمی‌کند (مرجع Account.kind). */
export const updateAccountTypeSchema = z.object({
  label: z.string().trim().min(1, "برچسب نوع الزامی است.").max(64).optional(),
  requiresName: z.boolean().optional(),
  sort: z.number().int().min(0).max(999).optional(),
});

export type UpdateAccountTypeInput = z.infer<typeof updateAccountTypeSchema>;
