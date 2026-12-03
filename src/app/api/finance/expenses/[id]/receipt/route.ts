import { errorToResponse } from "@core/errors";
import { faErrorMap, idParamSchema, parseOrFail } from "@core/validation";
import { expenseSession } from "@modules/finance/services/expense-access";
import { getExpenseReceipt } from "@modules/finance/services/expenses.service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await expenseSession();
    const { id } = parseOrFail(idParamSchema, await context.params, faErrorMap);
    const file = await getExpenseReceipt(id);
    const name = encodeURIComponent(file.name).replace(/['()*]/g, "");
    return new Response(file.data, { headers: {
      "Content-Type": file.type, "Content-Disposition": "inline; filename*=UTF-8''" + name,
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox", "Cache-Control": "private, no-store",
    } });
  } catch (error) { return errorToResponse(error); }
}
