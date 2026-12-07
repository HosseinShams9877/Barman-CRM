import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { accountingChequeCommand, accountingDirection } from "@modules/finance/schemas/accounting.schema";
import { readAccounting, updateAccountingCheque } from "@modules/finance/services/accounting.service";

function getSession() {
  return cookies().then((store) => requireSession(store.get(SESSION_COOKIE)?.value));
}

export async function GET(request: Request) {
  try {
    const session = await getSession();
    requirePermission(session, "finance.view");
    requirePermission(session, "money.view");
    requireFeature(session, "path:accounting");
    const direction = parseOrFail(accountingDirection, new URL(request.url).searchParams.get("direction"), faErrorMap);
    return NextResponse.json(await readAccounting(direction));
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    requirePermission(session, "finance.edit");
    requirePermission(session, "money.view");
    requireFeature(session, "path:accounting");
    const command = parseOrFail(accountingChequeCommand, await request.json().catch(() => ({})), faErrorMap);
    await updateAccountingCheque(command, session.name);
    return NextResponse.json({ saved: true });
  } catch (error) {
    return errorToResponse(error);
  }
}
