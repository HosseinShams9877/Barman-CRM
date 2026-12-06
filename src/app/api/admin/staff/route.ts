import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { parseOrFail, faErrorMap } from "@core/validation";
import { saveStaffSchema } from "@modules/admin/schemas/staff.schema";
import { listStaff, saveStaff } from "@modules/admin/services/staff.service";

async function authorizeStaff() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "staff.manage");
  requireFeature(session, "path:staff");
  requirePermission(session, "money.view");
  if (!session.roles.some((role) => role === "admin" || role === "finance")) {
    throw forbidden("دسترسی به پرونده کارکنان را ندارید.");
  }
}

export async function GET() {
  try {
    await authorizeStaff();
    return NextResponse.json(await listStaff());
  } catch (error) { return errorToResponse(error); }
}

export async function POST(request: Request) {
  try {
    await authorizeStaff();
    const input = parseOrFail(saveStaffSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveStaff(input), { status: input.id ? 200 : 201 });
  } catch (error) { return errorToResponse(error); }
}
