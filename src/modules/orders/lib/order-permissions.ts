import type { Role } from "@core/permissions";
import { getStageByStep } from "../constants/orderStage";

type OrderState = { status: string; stage: number; ownerId: string | null };

export function orderOwnerScope({ roles, userId }: { roles: readonly Role[]; userId: string }): string | undefined {
  return roles.every((role) => role === "sales") ? userId : undefined;
}

/** Stage ownership from Demo app/core.js:182-189. */
export function canActOnStage(order: OrderState, roles: readonly Role[], actorId: string): boolean {
  if (order.status !== "open") return false;
  if (roles.includes("management") || roles.includes("admin")) return true;
  const stage = getStageByStep(order.stage);
  if (!stage) return false;
  if (stage.who === "sales") {
    return (roles.includes("sales") && order.ownerId === actorId) || roles.includes("salesManager");
  }
  return roles.includes(stage.who);
}

/** Cancellation rules from Demo app/order.js:59. */
export function canCancelOrder(order: OrderState, roles: readonly Role[], actorId: string): boolean {
  return order.status === "open" && order.stage <= 5 && (
    roles.includes("management") ||
    roles.includes("admin") ||
    roles.includes("salesManager") ||
    (roles.includes("sales") && order.ownerId === actorId)
  );
}
