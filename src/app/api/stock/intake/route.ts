import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { stockExitWarehouseSchema } from "@modules/inventory/schemas/stock-exit.schema";
import { intakeCommandSchema } from "@modules/inventory/schemas/intake.schema";
import { changeIntake, getInspectionImage, listIntake } from "@modules/inventory/services/intake.service";

export async function GET(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.view");
    const query = new URL(request.url).searchParams;
    const photo = query.get("photo");
    if (photo !== null) {
      const id = parseOrFail(z.string().min(1).max(64), photo, faErrorMap);
      const image = await getInspectionImage(id, session);
      return new Response(new Uint8Array(image.bytes), {
        headers: { "Content-Type": image.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    const warehouse = parseOrFail(stockExitWarehouseSchema, query.get("warehouse"), faErrorMap);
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
