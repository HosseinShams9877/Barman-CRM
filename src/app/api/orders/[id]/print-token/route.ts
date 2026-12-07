/**
 * /api/orders/[id]/print-token — صدور توکن چاپ کوتاه‌مدت (PHASE_04 §۹ — R-01).
 *
 * الگوی ۵ مرحله‌ای CD-04: auth → permission → Zod → service → response.
 * مجوز: orders.view (درگاه چاپ — orders.print در ماتریس ۲۵تایی مجوزها
 * وجود ندارد؛ orders.view تولید/انبار هم دسترسی می‌دهند ولی نسخه
 * noMoney چاپ می‌کنند — R-32).
 *
 * توکن HMAC مقید است به order + کاربر درخواست‌کننده و در TTL
 * قابل‌پیکربندی (پیش‌فرض ۵ دقیقه) منقضی می‌شود. صفحه چاپ بدون کوکی
 * اجرا می‌شود.
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { prisma } from "@core/database/client";
import { errorToResponse, notFound } from "@core/errors";
import { requirePermission, shouldHideMoney } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, idParamSchema, parseOrFail } from "@core/validation";
import { issuePrintToken } from "@modules/orders/services/print.service";
import { orderOwnerScope } from "@modules/orders/lib/order-permissions";
import { z } from "zod";

/** POST /api/orders/[id]/print-token — صدور توکن چاپ. */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    // ۱) احراز هویت
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);

    requirePermission(session, "orders.view");
    const { id } = parseOrFail(idParamSchema, await ctx.params, faErrorMap);
    const view = parseOrFail(z.literal("invoice").optional(), new URL(req.url).searchParams.get("view") ?? undefined, faErrorMap);
    if (view) requireFeature(session, "path:invoices");
    const ownerId = orderOwnerScope(session);
    const order = await prisma.order.findUnique({
      where: { id, ...(ownerId ? { ownerId } : {}) },
      select: { id: true, stage: true, status: true, agreed: true },
    });
    if (!order) throw notFound("سفارش مورد نظر پیدا نشد.");
    if (view && (order.status === "cancelled" || (order.stage < 2 && !order.agreed))) {
      throw notFound("این پرونده در دسترس نیست.");
    }

    // ۴) سرویس — صدور توکن مقید به سفارش و کاربر
    const scopedSalesInvoice = Boolean(view && ownerId && session.roles.includes("sales"));
    const token = issuePrintToken(id, session, {
      invoice: Boolean(view), invoiceAmounts: scopedSalesInvoice, hideMoney: shouldHideMoney(session) && !scopedSalesInvoice,
    });

    // ۵) پاسخ — توکن در بدنه JSON برگردانده می‌شود
    return NextResponse.json({ token }, { status: 201 });
  } catch (error) {
    return errorToResponse(error);
  }
}
