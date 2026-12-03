import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission, shouldHideMoney } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { createStockExitSchema, stockExitWarehouseSchema } from "@modules/inventory/schemas/stock-exit.schema";
import { createStockExit, listStockExits } from "@modules/inventory/services/stock-exit.service";

export async function GET(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.view");
    const warehouse = parseOrFail(stockExitWarehouseSchema, new URL(request.url).searchParams.get("warehouse"), faErrorMap);
    return NextResponse.json(await listStockExits(warehouse, { ...session, hideMoney: shouldHideMoney(session) }));
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.moves");
    const input = parseOrFail(createStockExitSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await createStockExit(input, { ...session, hideMoney: shouldHideMoney(session) }), { status: 201 });
  } catch (error) {
    return errorToResponse(error);
  }
}
