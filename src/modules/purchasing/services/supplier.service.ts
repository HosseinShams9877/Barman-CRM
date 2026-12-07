/**
 * سرویس تأمین‌کننده — فقط خواندن (PHASE_06 §۵: مدیریت تأمین‌کنندگان در
 * فاز ۷ است؛ این فاز فقط فهرست را برای فرم خرید می‌خواند).
 *
 * فیلتر پیش‌فرض: تأمین‌کنندگان مواد خام (`kind: "raw"`) — خرید این فاز
 * فقط مواد اولیه را شامل می‌شود (PHASE_06 §۳.۴). با `includeAll` همه
 * نوع‌ها برمی‌گردند (BLANK استفاده در آینده).
 */
import { prisma } from "@core/database/client";
import type { SupplierKind, SupplierRow } from "../types/supplier.types";

export function purchaseItemIds(items: unknown, products: { id: string }[]) {
  return [...new Set([
    ...(Array.isArray(items) ? items.filter((item): item is string => typeof item === "string") : []),
    ...products.map((product) => product.id),
  ])];
}

/** GET /api/suppliers — فهرست تأمین‌کنندگان مواد خام (فقط‌خواندن). */
export async function listSuppliers(forPurchase = false): Promise<SupplierRow[]> {
  if (forPurchase) {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, kind: true, items: true, products: { select: { id: true } } },
    });
    return suppliers.map(({ id, name, kind, items, products }) => ({
      id, name, kind: kind as SupplierKind,
      itemIds: purchaseItemIds(items, products),
    }));
  }
  const rows = await prisma.supplier.findMany({
    where: { kind: "raw" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, kind: true },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind as SupplierKind }));
}
