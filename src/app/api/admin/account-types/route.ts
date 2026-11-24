/**
 * /api/admin/account-types — مدیریت انواع حساب (فاز ۱۰).
 *
 * الگوی ۵ مرحله‌ای CD-04. مجوز GET/POST → `admin.settings`
 * (فقط admin/management — FULL در admin.js:9).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { createAccountTypeSchema } from "@modules/customers/schemas/account-type.schema";
import {
  createAccountType,
  listAccountTypes,
} from "@modules/customers/services/account-type.service";

/** GET /api/admin/account-types — فهرست انواع با تعداد استفاده. */
export async function GET(): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.settings");

    const items = await listAccountTypes();
    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}

/** POST /api/admin/account-types — ایجاد نوع جدید. */
export async function POST(req: Request): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.settings");

    const raw = await req.json().catch(() => ({}));
    const input = parseOrFail(createAccountTypeSchema, raw, faErrorMap);
    const created = await createAccountType(input);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return errorToResponse(error);
  }
}
