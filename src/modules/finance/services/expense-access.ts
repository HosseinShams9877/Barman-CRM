import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { requirePermission } from "@core/permissions";

export async function expenseSession(write = false) {
  const session = await requireSession((await cookies()).get(SESSION_COOKIE)?.value);
  requirePermission(session, write ? "finance.edit" : "finance.view");
  requirePermission(session, "money.view");
  return session;
}
