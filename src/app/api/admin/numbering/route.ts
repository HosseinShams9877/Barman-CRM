import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { documentRulesSchema } from "@modules/settings/schemas/document-numbering.schema";
import { loadNumbering, saveNumbering } from "@modules/settings/services/document-numbering.service";

async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "admin.settings");
  requireFeature(session, "view:invoice-numbering");
}
export async function GET() {
  try {
    await authorize();
    return NextResponse.json(await loadNumbering());
  } catch (error) { return errorToResponse(error); }
}
export async function PUT(request: Request) {
  try {
    await authorize();
    const input = parseOrFail(documentRulesSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveNumbering(input));
  } catch (error) { return errorToResponse(error); }
}
