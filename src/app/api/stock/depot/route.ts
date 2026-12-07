import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { depotStock } from "@modules/inventory/services/depot-stock.service";
import { depotVariantField } from "@modules/inventory/schemas/move.schema";
import { orderOwnerScope } from "@modules/orders/lib/order-permissions";

const querySchema = z.object({
  line: z.enum(["prod", "agency"]),
  productId: z.string().trim().min(1).max(64).optional(),
  color: depotVariantField,
  model: depotVariantField,
  grade: depotVariantField,
});

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "inventory.view");
    const query = parseOrFail(querySchema, Object.fromEntries(new URL(request.url).searchParams), faErrorMap);
    return NextResponse.json(await depotStock({ ...query, ownerId: orderOwnerScope(session) }));
  } catch (error) {
    return errorToResponse(error);
  }
}
