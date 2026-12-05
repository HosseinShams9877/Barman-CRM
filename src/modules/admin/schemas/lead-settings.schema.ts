import { z } from "zod";

export const leadSettingsStages = ["raw", "opp", "pf"] as const;
const stage = z.enum(leadSettingsStages);
const key = z.string().min(1).max(40).regex(/^[a-zA-Z0-9_-]+$/);
const title = z.string().trim().min(1).max(80);
export const leadColumnSchema = z.object({ stage, key, label: title, color: z.string().regex(/^#[0-9a-fA-F]{6}$/) });
export const leadRuleSchema = z.object({
  title,
  schedule: z.enum(["none", "calendar", "delay"]),
  destination: z.string().regex(/^(?:(?:raw|opp|pf):[a-zA-Z0-9_-]{1,40})?$/),
  action: z.string().trim().max(100),
  days: z.number().int().min(0).max(365),
});
export const leadRulesSchema = z.array(leadRuleSchema).min(1).max(80);
export const leadSettingsSchema = z.object({ columns: z.array(leadColumnSchema).max(90), rules: leadRulesSchema.optional() })
  .superRefine(({ columns, rules }, ctx) => {
    if (rules && leadSettingsStages.some((stage) => !columns.some((column) => column.stage === stage))) {
      ctx.addIssue({ code: "custom", path: ["columns"], message: "هر مرحله باید دست‌کم یک ستون داشته باشد." });
    }
    if (leadSettingsStages.some((stage) => {
      const group = columns.filter((column) => column.stage === stage);
      return new Set(group.map((column) => column.key)).size !== group.length || new Set(group.map((column) => column.label)).size !== group.length;
    })) ctx.addIssue({ code: "custom", path: ["columns"], message: "عنوان‌ها و شناسه‌های هر مرحله باید یکتا باشند." });
    if (rules && new Set(rules.map((rule) => rule.title)).size !== rules.length) {
      ctx.addIssue({ code: "custom", path: ["rules"], message: "عنوان نتیجه‌های تماس باید یکتا باشد." });
    }
    if (rules?.some((rule) => rule.destination && !columns.some((column) => [column.stage, column.key].join(":") === rule.destination))) {
      ctx.addIssue({ code: "custom", path: ["rules"], message: "مقصد انتقال را از ستون‌های موجود انتخاب کنید." });
    }
  });
export type LeadColumn = z.infer<typeof leadColumnSchema>;
export type LeadRule = z.infer<typeof leadRuleSchema>;
export type LeadSettings = { columns: LeadColumn[]; rules: LeadRule[] };

export const defaultLeadRules: LeadRule[] = [
  "پاسخ نداد", "مشغول بود", "صحبت اولیه", "اطلاعات اولیه گرفته شد", "بازدید یا جلسه هماهنگ شد",
  "درخواست تماس دوباره", "کاتالوگ / نمونه خواست", "پیش‌فاکتور خواست", "متراژ و نیاز مشخص شد", "سایر",
].map((title) => ({ title, schedule: "none", destination: "", action: "", days: 0 }));
