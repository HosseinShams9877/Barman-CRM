/**
 * پیش‌نمایش پیش‌فاکتور — محاسبه مبالغ و برنامه پرداخت بدون ذخیره (فاز ۱۰).
 *
 * الگوی ۵ مرحله‌ای CD-04. مجوز `orders.create` (فرم پیش‌فاکتور).
 * محاسبه در سرور انجام می‌شود (CD-29 — مبالغ محاسبه، نه ذخیره) تا فرم
 * کلاینت همان اعداد authoritative را نشان دهد.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { createOrderSchema } from "@modules/orders/schemas/order.schema";
import { previewOrder } from "@modules/orders/services/order.service";

/** POST /api/orders/preview — خروجی calc + plan برای فرم. */
export async function POST(req: Request): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "orders.create");

    const raw = await req.json().catch(() => ({}));
    const input = parseOrFail(createOrderSchema, raw, faErrorMap);
    const result = await previewOrder(input);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}
