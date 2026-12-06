import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { listLists, saveLists } from "@modules/admin/services/lists.service";

const schema = z.object({
  items: z.array(z.string().trim().min(1).max(80))
    .min(1, "دست‌کم یک سمت تعریف کنید.").max(256)
    .refine((items) => new Set(items).size === items.length, "عنوان‌ها باید کامل و یکتا باشند."),
  rev: z.number().int().nonnegative().nullable(),
});
async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "admin.lists");
  requireFeature(session, "view:contact-roles");
}
export async function GET() {
  try {
    await authorize();
    const lists = await listLists();
    const roles = lists.find(({ key }) => key === "roles");
    return NextResponse.json({ items: roles?.items ?? [], rev: roles?.rev ?? null });
  } catch (error) { return errorToResponse(error); }
}
export async function PUT(request: Request) {
  try {
    await authorize();
    const { items, rev } = parseOrFail(schema, await request.json().catch(() => null), faErrorMap);
    const lists = await saveLists({ lists: { roles: items } }, { roles: rev });
    const roles = lists.find(({ key }) => key === "roles");
    return NextResponse.json({ items: roles?.items ?? [], rev: roles?.rev ?? null });
  } catch (error) { return errorToResponse(error); }
}
