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
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { createOrderSchema } from "@modules/orders/schemas/order.schema";
import { previewOrder } from "@modules/orders/services/order.service";
import { z } from "zod";

/** POST /api/orders/preview — خروجی calc + plan برای فرم. */
export async function POST(req: Request): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "orders.create");
    requireFeature(session, "quoteCreate");

    const raw = await req.json().catch(() => ({}));
    const input = parseOrFail(createOrderSchema, raw, faErrorMap);
    const view = parseOrFail(z.literal("quote").optional(), new URL(req.url).searchParams.get("view") ?? undefined, faErrorMap);
    const result = await previewOrder(input, session.roles, view === "quote");
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return errorToResponse(error);
  }
}
