import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { readDepotQueue } from "@modules/orders/services/order.service";

export async function GET() {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "orders.view");
    if (!session.roles.includes("depot") && !session.roles.includes("management")) throw forbidden();
    return NextResponse.json({ items: await readDepotQueue() });
  } catch (error) { return errorToResponse(error); }
}
