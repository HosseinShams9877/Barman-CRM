import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { readSendChannels } from "@modules/orders/services/send-channels.service";

export async function GET() {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "orders.view");
    requireFeature(session, "path:invoices");
    return NextResponse.json({ items: await readSendChannels() });
  } catch (error) { return errorToResponse(error); }
}
