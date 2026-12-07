import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { hasPermission, requirePermission, shouldHideMoney } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { readProductCatalog } from "@modules/admin/services/catalog.service";

export async function GET(): Promise<Response> {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "catalog.products.read");
    const sales = session.roles.includes("sales");
    if (sales) requireFeature(session, "path:products");
    const catalog = await readProductCatalog(shouldHideMoney(session) && !sales, hasPermission(session, "catalog.products.edit"));
    if (sales) {
      return NextResponse.json({ ...catalog, items: catalog.items.filter((item) => item.active)
        .map(({ bomCost: _cost, bom: _bom, ...product }) => product) });
    }
    return NextResponse.json(catalog);
  } catch (error) {
    return errorToResponse(error);
  }
}
