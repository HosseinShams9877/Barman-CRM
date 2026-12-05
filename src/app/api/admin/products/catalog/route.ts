import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { hasPermission, requirePermission, shouldHideMoney } from "@core/permissions";
import { readProductCatalog } from "@modules/admin/services/catalog.service";

export async function GET(): Promise<Response> {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "catalog.products.read");
    return NextResponse.json(await readProductCatalog(shouldHideMoney(session), hasPermission(session, "catalog.products.edit")));
  } catch (error) {
    return errorToResponse(error);
  }
}
