import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { stockExitWarehouseSchema } from "@modules/inventory/schemas/stock-exit.schema";
import { intakeCommandSchema } from "@modules/inventory/schemas/intake.schema";
import { changeIntake, listIntake } from "@modules/inventory/services/intake.service";

export async function GET(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.view");
    const warehouse = parseOrFail(stockExitWarehouseSchema, new URL(request.url).searchParams.get("warehouse"), faErrorMap);
    return NextResponse.json(await listIntake(warehouse, session));
  } catch (error) { return errorToResponse(error); }
}
export async function POST(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.moves");
    const command = parseOrFail(intakeCommandSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await changeIntake(command, session));
  } catch (error) { return errorToResponse(error); }
}
