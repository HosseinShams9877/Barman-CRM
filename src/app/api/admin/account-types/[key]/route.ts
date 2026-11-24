/**
 * /api/admin/account-types/[key] — ویرایش/حذف نوع حساب (فاز ۱۰).
 *
 * مجوز PATCH/DELETE → `admin.settings` (admin/management).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { updateAccountTypeSchema } from "@modules/customers/schemas/account-type.schema";
import {
  deleteAccountType,
  updateAccountType,
} from "@modules/customers/services/account-type.service";

/** PATCH /api/admin/account-types/[key] — ویرایش برچسب/نیاز به نام/ترتیب. */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ key: string }> },
): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.settings");

    const { key } = await ctx.params;
    const raw = await req.json().catch(() => ({}));
    const input = parseOrFail(updateAccountTypeSchema, raw, faErrorMap);
    const updated = await updateAccountType(decodeURIComponent(key), input);
    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}

/** DELETE /api/admin/account-types/[key] — حذف نوع بدون استفاده. */
export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ key: string }> },
): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.settings");

    const { key } = await ctx.params;
    await deleteAccountType(decodeURIComponent(key));
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}
