import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { faErrorMap, parseOrFail } from "@core/validation";
import { payrollCommandSchema } from "@modules/finance/schemas/payroll.schema";
import { listPayroll, savePayroll } from "@modules/finance/services/payroll.service";

async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "staff.manage");
  requirePermission(session, "money.view");
  return session;
}
export async function GET() {
  try {
    await authorize();
    return NextResponse.json(await listPayroll());
  } catch (error) { return errorToResponse(error); }
}
export async function POST(request: Request) {
  try {
    const session = await authorize();
    requirePermission(session, "finance.edit");
    const command = parseOrFail(payrollCommandSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await savePayroll(command, session));
  } catch (error) { return errorToResponse(error); }
}
