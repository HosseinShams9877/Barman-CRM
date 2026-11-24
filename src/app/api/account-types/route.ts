/**
 * /api/account-types — فهرست انواع حساب (فاز ۱۰).
 *
 * GET فقط برای فرم‌ها/فیلترها: مجوز `customers.view`. مدیریت
 * (ایجاد/ویرایش/حذف) در `/api/admin/account-types` با `admin.settings`.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { listAccountTypes } from "@modules/customers/services/account-type.service";

/** GET /api/account-types — همه انواع حساب. */
export async function GET(): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "customers.view");

    const items = await listAccountTypes();
    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}
