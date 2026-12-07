import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { hasPermission, requirePermission } from "@core/permissions";
import { parseOrFail, faErrorMap } from "@core/validation";
import { panelReportSchema } from "@modules/reports/schemas/panel-report.schema";
import { financeFollowupOwners, financeFollowupReport, leadTeamReport, profitReport } from "@modules/reports/services/panel-report.service";

export async function GET(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "reports.view");
    const query = parseOrFail(panelReportSchema, Object.fromEntries(new URL(request.url).searchParams), faErrorMap);
    const manager = session.roles.includes("management");
    if (query.view === "lead-team") {
      requirePermission(session, "leads.view");
      return NextResponse.json({ items: await leadTeamReport(query.line, hasPermission(session, "leads.viewAll") ? undefined : session.userId) });
    }
    requirePermission(session, "money.view");
    if (query.view === "followup") {
      if (!manager && !session.roles.includes("finance") && !session.roles.includes("salesManager")) throw forbidden();
      const [items, owners] = await Promise.all([financeFollowupReport(), financeFollowupOwners()]);
      return NextResponse.json({ items, owners });
    }
    if (!manager) throw forbidden();
    requirePermission(session, "finance.view");
    return NextResponse.json(await profitReport(query.from, query.to));
  } catch (error) { return errorToResponse(error); }
}
