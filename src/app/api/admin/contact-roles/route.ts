import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { listLists, saveLists } from "@modules/admin/services/lists.service";

const schema = z.array(z.string().trim().min(1).max(80)).max(256);
async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "admin.lists");
}
export async function GET() {
  try {
    await authorize();
    const lists = await listLists();
    return NextResponse.json({ items: lists.find(({ key }) => key === "roles")?.items ?? [] });
  } catch (error) { return errorToResponse(error); }
}
export async function PUT(request: Request) {
  try {
    await authorize();
    const items = parseOrFail(schema, await request.json().catch(() => null), faErrorMap);
    const result = [...new Set(items)];
    await saveLists({ lists: { roles: result } });
    return NextResponse.json({ items: result });
  } catch (error) { return errorToResponse(error); }
}
