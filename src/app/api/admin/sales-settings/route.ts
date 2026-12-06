import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { getSettings } from "@modules/settings/services/settings.service";
import { saveDiscountCaps } from "@modules/admin/services/settings.service";

const roles = z.enum(["sales", "salesManager", "management", "finance"]);
const schema = z.record(roles, z.number().min(0).max(100));
async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "admin.settings");
  requireFeature(session, "view:sales-settings");
}
export async function GET() {
  try {
    await authorize();
    const { discountCap } = await getSettings();
    return NextResponse.json({ caps: discountCap ?? {} });
  } catch (error) { return errorToResponse(error); }
}
export async function PUT(request: Request) {
  try {
    await authorize();
    const caps = parseOrFail(schema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json({ caps: await saveDiscountCaps(caps) });
  } catch (error) { return errorToResponse(error); }
}
