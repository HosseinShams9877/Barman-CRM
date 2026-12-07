import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { requirePermission, hasPermission } from "@core/permissions";
import { badRequest, errorToResponse, forbidden } from "@core/errors";
import { requireFeature } from "@core/permissions/requirePermission";
import { parseOrFail, faErrorMap } from "@core/validation";
import { getLeadBoard, saveSalesLeadLabels, setLeadColumn } from "@modules/leads/services/board.service";
import { leadStageSchema } from "@modules/leads/schemas/lead.schema";

export async function GET(request: Request) {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "leads.view");
    requireFeature(session, "path:leads");
    const scope = { userId: session.userId, restrictToOwner: !hasPermission(session, "leads.viewAll") };
    const salesPanel = session.roles.some((role) => role === "sales" || role === "salesManager") && new URL(request.url).searchParams.get("view") === "sales";
    return NextResponse.json(await getLeadBoard(scope, salesPanel));
  } catch (error) { return errorToResponse(error); }
}
export async function PATCH(request: Request) {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "leads.edit");
    requireFeature(session, "path:leads");
    const input = parseOrFail(z.object({
      id: z.string().min(1).max(64), stage: leadStageSchema, column: z.string().min(1).max(64),
      movement: z.object({ from: z.string().min(1).max(64), revision: z.number().nonnegative().int().max(Number.MAX_SAFE_INTEGER),
        event: z.string().trim().min(1).max(120), reason: z.string().trim().min(1).max(1000) }).optional(),
    }), await request.json().catch(() => null), faErrorMap);
    if (session.roles[0] === "sales" && (!input.movement || !["raw", "opp"].includes(input.stage))) {
      throw badRequest("رویداد و توضیح آن را وارد کنید.");
    }
    return NextResponse.json(await setLeadColumn(input.id, input.stage, input.column,
      { userId: session.userId, restrictToOwner: !hasPermission(session, "leads.viewAll") }, input.movement));
  } catch (error) { return errorToResponse(error); }
}

export async function PUT(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "leads.edit");
    requireFeature(session, "path:leads");
    if (!session.roles.some((role) => role === "sales" || role === "salesManager")) throw forbidden();
    const input = parseOrFail(z.object({ stage: z.enum(["raw", "opp"]),
      names: z.array(z.string().trim().min(1).max(45)).min(1).max(30) }), await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveSalesLeadLabels(session.userId, input.stage, input.names));
  } catch (error) { return errorToResponse(error); }
}
