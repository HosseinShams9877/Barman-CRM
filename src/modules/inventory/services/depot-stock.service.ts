import { prisma } from "@core/database/client";
import { notFound } from "@core/errors";
import type { DepotStockDetail } from "../types/depot-stock.types";

type Options = { line: "prod" | "agency"; productId?: string; color?: string; model?: string; grade?: string; ownerId?: string };
const key = (productId: string, color: string, model = "", grade = "") => JSON.stringify([productId, color, model, grade]);
const round = (amount: number) => Math.round(amount * 1000) / 1000;

/** History and reservations use the color from the linked order when the product has one color in that file. */
export async function depotStock({ line, productId, color, model, grade, ownerId }: Options) {
  const products = await prisma.product.findMany({
    where: { line, ...(productId ? { id: productId } : {}) },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, code: true, unit: true, supplier: { select: { name: true } } },
  });
  const ids = products.map((product) => product.id);
  const byId = new Map(products.map((product) => [product.id, product]));
  const [moves, holds, exits] = await Promise.all([
    prisma.move.findMany({ where: { wh: "depot", item: { in: ids } }, orderBy: [{ at: "asc" }, { id: "asc" }],
      select: { id: true, at: true, kind: true, item: true, qty: true, ref: true, locationName: true, model: true, color: true, grade: true } }),
    prisma.reservation.findMany({
      where: { productId: { in: ids }, order: { status: "open" } },
      select: { id: true, productId: true, qty: true, createdAt: true, order: {
        select: { id: true, ownerId: true, stage: true, account: { select: { name: true } },
          items: { where: { productId: { in: ids } }, orderBy: { id: "asc" }, select: { productId: true, qty: true, color: true } } },
      } },
    }),
    prisma.stockExitLine.findMany({ where: { itemId: { in: ids }, exit: { warehouse: "depot", status: "approved" } },
      select: { id: true, itemId: true, qty: true, model: true, color: true, grade: true, exit: { select: { id: true, recipient: true, approvedAt: true, createdAt: true } } } }),
  ]);
  const references = [...new Set(moves.flatMap((move) => move.ref ? [move.ref] : []))];
  const orders = await prisma.order.findMany({ where: { id: { in: references } }, select: {
    id: true, ownerId: true,
    items: { where: { productId: { in: ids } }, select: { productId: true, color: true } },
  } });
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const rows = new Map<string, DepotStockDetail>();
  const populated = new Set<string>();
  const findRow = (id: string, shade: string, variantModel = "", variantGrade = "") => {
    const rowKey = key(id, shade, variantModel, variantGrade);
    const current = rows.get(rowKey);
    if (current) return current;
    const product = byId.get(id)!;
    const row: DepotStockDetail = { productId: id, name: product.name, code: product.code, unit: product.unit,
      supplier: product.supplier?.name ?? null, color: shade, model: variantModel, grade: variantGrade,
      onHand: 0, reserved: 0, available: 0, history: [], holds: [] };
    populated.add(id);
    rows.set(rowKey, row);
    return row;
  };
  for (const move of moves) {
    const order = move.ref ? orderById.get(move.ref) : undefined;
    const colors = new Set(order?.items.filter((item) => item.productId === move.item).map((item) => item.color.trim()));
    const inferred = colors.size === 1 && ["prod", "sale"].includes(move.kind) ? colors.values().next().value ?? "" : "";
    const row = findRow(move.item, move.color || inferred, move.model, move.grade);
    row.onHand += move.qty;
    if (productId) row.history.push({ id: move.id, qty: move.qty, at: Number(move.at), kind: move.kind,
      reference: ownerId && order?.ownerId !== ownerId && order ? null : move.ref,
      location: move.locationName, balance: round(row.onHand) });
  }
  for (const hold of holds) {
    let remaining = hold.qty;
    const reserve = (quantity: number, shade: string, index: string) => {
      const row = findRow(hold.productId, shade);
      row.reserved += quantity;
      const visible = !ownerId || hold.order.ownerId === ownerId;
      if (productId) row.holds.push({ id: hold.id + index, reference: visible ? hold.order.id : null,
        recipient: visible ? hold.order.account?.name ?? null : null,
        qty: quantity, at: Number(hold.createdAt), stage: hold.order.stage });
    };
    for (const [index, item] of hold.order.items.entries()) {
      if (item.productId !== hold.productId || remaining <= 0) continue;
      const reserved = Math.min(remaining, item.qty);
      if (reserved <= 0) continue;
      reserve(reserved, item.color.trim(), String(index));
      remaining -= reserved;
    }
    if (remaining > 0) reserve(remaining, "", "-rest");
  }
  for (const line of exits) {
    const row = findRow(line.itemId, line.color ?? "", line.model ?? "", line.grade ?? "");
    row.reserved += line.qty;
    if (productId) row.holds.push({ id: line.id, reference: ownerId ? null : line.exit.id,
      recipient: ownerId ? null : line.exit.recipient, qty: line.qty, stage: null, at: Number(line.exit.approvedAt ?? line.exit.createdAt) });
  }
  for (const id of ids) if (!populated.has(id)) findRow(id, "");
  for (const row of rows.values()) {
    row.available = round(row.onHand - row.reserved);
    row.onHand = round(row.onHand);
    row.reserved = round(row.reserved);
  }
  if (productId) {
    const detail = rows.get(key(productId, color ?? "", model, grade));
    if (!detail) throw notFound("کالا پیدا نشد.");
    return { detail: { ...detail, history: detail.history.reverse(), holds: detail.holds.sort((a, b) => b.at - a.at) } };
  }
  const summaries = [...rows.values()].map(({ history, holds, ...row }) => { void history; void holds; return row; });
  return { items: summaries.sort((a, b) => a.name.localeCompare(b.name, "fa") || a.model.localeCompare(b.model, "fa")
    || a.color.localeCompare(b.color, "fa") || a.grade.localeCompare(b.grade, "fa")) };
}
