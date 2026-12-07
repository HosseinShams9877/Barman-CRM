import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { hasPermission, requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, idParamSchema, parseOrFail } from "@core/validation";
import { salesLeadActionSchema } from "@modules/leads/schemas/sales-lead-action.schema";
import { applySalesLeadAction, getSalesLeadDialog } from "@modules/leads/services/sales-lead.service";

type Context = { params: Promise<{ id: string }> };

async function authorize(context: Context, edit = false) {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session.roles.some((role) => role === "sales" || role === "salesManager")) throw forbidden();
  requirePermission(session, edit ? "leads.edit" : "leads.view");
  requireFeature(session, "path:leads");
  const { id } = parseOrFail(idParamSchema, await context.params, faErrorMap);
  const ownerId = hasPermission(session, "leads.viewAll") ? undefined : session.userId;
  return { id, session, ownerId };
}

export async function GET(_request: Request, context: Context) {
  try {
    const { id, session, ownerId } = await authorize(context);
    return NextResponse.json(await getSalesLeadDialog(id, session, ownerId));
  } catch (error) { return errorToResponse(error); }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { id, session, ownerId } = await authorize(context, true);
    const action = parseOrFail(salesLeadActionSchema, await request.json().catch(() => null), faErrorMap);
    if (action.action === "opportunity") requirePermission(session, "customers.edit");
    return NextResponse.json(await applySalesLeadAction(id, action, session, ownerId));
  } catch (error) { return errorToResponse(error); }
}
