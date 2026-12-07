import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { quoteCustomerSchema } from "@modules/orders/schemas/quote-customer.schema";
import { createQuoteCustomer, quoteCustomerOptions } from "@modules/orders/services/quote-customer.service";

async function requireQuoteCustomerSession() {
  const store = await cookies();
  const session = await requireSession(store.get(SESSION_COOKIE)?.value);
  requireFeature(session, "quoteCreate");
  requirePermission(session, "customers.create");
  requirePermission(session, "leads.create");
  return session;
}

export async function GET() {
  try {
    const session = await requireQuoteCustomerSession();
    requirePermission(session, "orders.create");
    return NextResponse.json(await quoteCustomerOptions());
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireQuoteCustomerSession();
    const customer = parseOrFail(quoteCustomerSchema, await request.json().catch(() => null), faErrorMap);
    requirePermission(session, customer.orderId ? "orders.edit" : "orders.create");
    return NextResponse.json(await createQuoteCustomer(customer, session), { status: 201 });
  } catch (error) {
    return errorToResponse(error);
  }
}
