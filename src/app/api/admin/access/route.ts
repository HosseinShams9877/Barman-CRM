import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { errorToResponse } from "@core/errors";
import { parseOrFail, faErrorMap } from "@core/validation";
import { historyFilter, roleKey, saveFeaturesSchema, saveRoleSchema } from "@modules/admin/schemas/access.schema";
import { deleteRole, listAccessHistory, listAccessRoles, savePanelFeatures, saveRole } from "@modules/admin/services/access.service";

export async function GET(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.users");
    requireFeature(session, "view:users");
    const query = new URL(request.url).searchParams;
    if (query.has("history")) {
      const user = query.get("user");
      const id = user === null ? undefined : parseOrFail(historyFilter, user, faErrorMap);
      return NextResponse.json({ items: await listAccessHistory(id) });
    }
    return NextResponse.json({ items: await listAccessRoles() });
  } catch (error) { return errorToResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.users");
    requireFeature(session, "view:users");
    const input = parseOrFail(saveFeaturesSchema, await request.json().catch(() => null), faErrorMap);
    await savePanelFeatures(input, session.name);
    return new Response(null, { status: 204 });
  } catch (error) { return errorToResponse(error); }
}

export async function PUT(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.users");
    requireFeature(session, "view:users");
    const input = parseOrFail(saveRoleSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveRole(input, session.name), { status: input.key ? 200 : 201 });
  } catch (error) { return errorToResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
    requirePermission(session, "admin.users");
    requireFeature(session, "view:users");
    const key = parseOrFail(roleKey, new URL(request.url).searchParams.get("key"), faErrorMap);
    await deleteRole(key, session.name);
    return new Response(null, { status: 204 });
  } catch (error) { return errorToResponse(error); }
}
