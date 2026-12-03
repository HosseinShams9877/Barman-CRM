import { NextResponse } from "next/server";
import { badRequest, errorToResponse } from "@core/errors";
import { faErrorMap, parseOrFail } from "@core/validation";
import { expenseSchema, expenseFilterSchema } from "@modules/finance/schemas/expenses.schema";
import { expenseSession } from "@modules/finance/services/expense-access";
import { createOtherExpense, listOtherExpenses } from "@modules/finance/services/expenses.service";

export async function GET(request: Request) {
  try {
    await expenseSession();
    const filters = parseOrFail(expenseFilterSchema, Object.fromEntries(new URL(request.url).searchParams), faErrorMap);
    return NextResponse.json(await listOtherExpenses(filters));
  } catch (error) { return errorToResponse(error); }
}
export async function POST(request: Request) {
  try {
    const session = await expenseSession(true);
    if (Number(request.headers.get("content-length") ?? 0) > 1_100_000) throw badRequest("پیوست رسید حداکثر ۱ مگابایت است.");
    const data = await request.formData().catch(() => null);
    if (!data) throw badRequest("فرم هزینه معتبر نیست.");
    const input = parseOrFail(expenseSchema, Object.fromEntries(data), faErrorMap);
    const attachment = data.get("receipt");
    return NextResponse.json(await createOtherExpense(input, session.userId, attachment instanceof File ? attachment : undefined), { status: 201 });
  } catch (error) { return errorToResponse(error); }
}
