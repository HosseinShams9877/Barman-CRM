import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse, forbidden } from "@core/errors";
import { hasPermission, requirePermission } from "@core/permissions";
import { requireFeature } from "@core/permissions/requirePermission";
import { faErrorMap, parseOrFail } from "@core/validation";
import { salesCustomerCreate, salesCustomerQuery, salesCustomerSave } from "@modules/customers/schemas/sales-customer.schema";
import { readContactRoles } from "@modules/customers/services/contact-roles.service";
import { createSalesCustomer, listSalesCustomers, readSalesCustomer, saveSalesCustomer } from "@modules/customers/services/sales-customer.service";

async function authorize() {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, "customers.view");
  requireFeature(session, "path:customers");
  // customers.js:64 — مدیر فروش و مالی همه مشتریان را می‌بینند.
  const team = session.roles.includes("salesManager") || session.roles.includes("finance");
  if (!team && !session.roles.includes("sales")) throw forbidden();
  return { session, ownerId: team ? undefined : session.userId };
}

export async function GET(request: Request) {
  try {
    const { session, ownerId } = await authorize();
    const { customer, q } = parseOrFail(salesCustomerQuery, Object.fromEntries(new URL(request.url).searchParams), faErrorMap);
    const viewOrders = hasPermission(session, "orders.view");
    const data = customer ? await readSalesCustomer(customer, ownerId, viewOrders)
      : { items: await listSalesCustomers(q, ownerId, viewOrders), roles: await readContactRoles() };
    return NextResponse.json(data);
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { session, ownerId } = await authorize();
    requirePermission(session, "customers.edit");
    const input = parseOrFail(salesCustomerSave, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await saveSalesCustomer(input, ownerId, hasPermission(session, "orders.view")));
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { session } = await authorize();
    if (!session.roles.includes("finance")) throw forbidden();
    requirePermission(session, "customers.create");
    const input = parseOrFail(salesCustomerCreate, await request.json().catch(() => null), faErrorMap);
    return NextResponse.json(await createSalesCustomer(input, session.userId), { status: 201 });
  } catch (error) {
    return errorToResponse(error);
  }
}
