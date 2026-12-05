import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { requirePermission, shouldHideMoney } from "@core/permissions";
import { parseOrFail, faErrorMap } from "@core/validation";
import { financeHistoryKey, financeFollowupSchema } from "@modules/finance/schemas/followup.schema";
import { listFinanceFollowups, saveFinanceFollowup } from "@modules/finance/services/followup.service";
import { financeFollowupReport } from "@modules/reports/services/panel-report.service";

export async function GET(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "orders.view");
    const sales = session.roles.includes("sales");
    const query = new URL(request.url).searchParams;
    if (!sales) {
      requirePermission(session, "reports.view");
      if (!session.roles.some((role) => ["management", "finance", "salesManager"].includes(role))) throw forbidden();
    }
    if (!query.has("orderId") && sales) return NextResponse.json({ items: await financeFollowupReport(session.userId, true, shouldHideMoney(session)) });
    const { orderId, receivableId } = parseOrFail(financeHistoryKey, Object.fromEntries(query), faErrorMap);
    return NextResponse.json({ items: await listFinanceFollowups(orderId, receivableId, sales ? session.userId : undefined) });
  } catch (error) { return errorToResponse(error); }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "orders.edit");
    if (!session.roles.includes("sales")) throw forbidden();
    const input = parseOrFail(financeFollowupSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveFinanceFollowup(input, session.userId, session.name), { status: 201 });
  } catch (error) { return errorToResponse(error); }
}
