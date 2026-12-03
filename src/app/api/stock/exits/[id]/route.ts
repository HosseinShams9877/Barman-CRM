import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission, shouldHideMoney } from "@core/permissions";
import { faErrorMap, idParamSchema, parseOrFail } from "@core/validation";
import { changeStockExitSchema } from "@modules/inventory/schemas/stock-exit.schema";
import { changeStockExit } from "@modules/inventory/services/stock-exit.service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.moves");
    const { id } = parseOrFail(idParamSchema, await context.params, faErrorMap);
    const command = parseOrFail(changeStockExitSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await changeStockExit(id, command, { ...session, hideMoney: shouldHideMoney(session) }));
  } catch (error) {
    return errorToResponse(error);
  }
}
