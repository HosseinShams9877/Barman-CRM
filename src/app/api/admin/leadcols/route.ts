/**
 * /api/admin/leadcols — ستون‌های بورد سرنخ (فاز ۸ — بازگرداندن تب Demo).
 *
 * ذخیره حداقلی در ردیف List کلید "leadcols" (بدون تغییر schema).
 *
 * الگوی ۵ مرحله‌ای CD-04: auth → permission → Zod → service → response.
 * مجوزها: GET برای هر کسی که بورد سرنخ را می‌بیند (leads.view) یا
 * مدیریت فهرست‌ها (admin.lists)؛ PUT فقط admin.lists (admin/management).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { hasPermission, requireAnyPermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { parseOrFail, faErrorMap } from "@core/validation";
import { getLeadSettings, saveLeadCols } from "@modules/admin/services/leadcols.service";
import { defaultLeadRules, leadSettingsSchema } from "@modules/admin/schemas/lead-settings.schema";

/** GET /api/admin/leadcols — ستون‌های بورد (پیش‌فرض‌های Demo در نبود داده). */
export async function GET(): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requireAnyPermission(session, ["leads.view", "admin.lists"]);
    const features = session.panelFeatures;
    if (features && !(
      (hasPermission(session, "leads.view") && features.includes("path:leads")) ||
      (hasPermission(session, "admin.lists") && features.includes("view:lead-settings"))
    )) throw forbidden();

    const { columns, rules } = await getLeadSettings();
    return NextResponse.json({ columns, rules }, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}

/** PUT /api/admin/leadcols — ذخیره ستون‌ها (admin.lists). */
export async function PUT(req: Request): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requireAnyPermission(session, ["admin.lists"]);
    requireFeature(session, "view:lead-settings");

    const raw = await req.json().catch(() => null);
    const input = parseOrFail(leadSettingsSchema, raw, faErrorMap);

    const columns = await saveLeadCols(input);
    return NextResponse.json({ columns, rules: input.rules ?? defaultLeadRules }, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}
