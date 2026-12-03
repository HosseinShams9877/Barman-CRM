import { NextResponse } from "next/server";
import { errorToResponse } from "@core/errors";
import { faErrorMap, parseOrFail } from "@core/validation";
import { pettyChargeSchema } from "@modules/finance/schemas/expenses.schema";
import { expenseSession } from "@modules/finance/services/expense-access";
import { chargePettyCash, listPettyCharges } from "@modules/finance/services/expenses.service";

export async function GET() {
  try {
    await expenseSession();
    return NextResponse.json(await listPettyCharges());
  } catch (error) { return errorToResponse(error); }
}
export async function POST(request: Request) {
  try {
    const session = await expenseSession(true);
    const charge = parseOrFail(pettyChargeSchema, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await chargePettyCash(charge, session.userId), { status: 201 });
  } catch (error) { return errorToResponse(error); }
}
