import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { hasPermission, requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { salesCustomerQuery, salesCustomerSave } from "@modules/customers/schemas/sales-customer.schema";
import { listSalesCustomers, readSalesCustomer, saveSalesCustomer } from "@modules/customers/services/sales-customer.service";

async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "customers.view");
  requireFeature(session, "path:customers");
  if (!session.roles.includes("sales")) throw forbidden();
  return session;
}

export async function GET(request: Request) {
  try {
    const session = await authorize();
    const { customer, q } = parseOrFail(salesCustomerQuery, Object.fromEntries(new URL(request.url).searchParams), faErrorMap);
    const viewOrders = hasPermission(session, "orders.view");
    const data = customer ? await readSalesCustomer(customer, session.userId, viewOrders)
      : { items: await listSalesCustomers(q, session.userId, viewOrders) };
    return NextResponse.json(data);
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await authorize();
    requirePermission(session, "customers.edit");
    const input = parseOrFail(salesCustomerSave, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveSalesCustomer(input, session.userId, hasPermission(session, "orders.view")));
  } catch (error) {
    return errorToResponse(error);
  }
}
