import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { parseOrFail, faErrorMap } from "@core/validation";
import { depotLocationCommandSchema, depotLocationSchema } from "@modules/inventory/schemas/depot-location.schema";
import { changeDepotLocation, createDepotLocation, listDepotLocations } from "@modules/inventory/services/depot-location.service";

async function depotSession(write: boolean) {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, write ? "inventory.moves" : "inventory.view");
  if (!session.roles.includes("depot") && (write || !session.roles.includes("management"))) {
    throw forbidden("دسترسی به تنظیمات دپو را ندارید.");
  }
}

export async function GET() {
  try {
    await depotSession(false);
    return NextResponse.json(await listDepotLocations());
  } catch (error) { return errorToResponse(error); }
}

export async function POST(request: Request) {
  try {
    await depotSession(true);
    const input = parseOrFail(depotLocationSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await createDepotLocation(input), { status: 201 });
  } catch (error) { return errorToResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    await depotSession(true);
    const command = parseOrFail(depotLocationCommandSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await changeDepotLocation(command));
  } catch (error) { return errorToResponse(error); }
}
