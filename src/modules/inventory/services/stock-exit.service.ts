import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict, forbidden, notFound } from "@core/errors";
import { instantToJalaliIso, jalaliToInstant, parseJalali } from "@core/calendar";
import type { Role } from "@core/permissions";
import { nextPrefixedId } from "@core/database/ids";
import type { ChangeStockExit, CreateStockExit, StockExitWarehouse } from "../schemas/stock-exit.schema";
import type { StockExitRow, StockExitStatus } from "../types/stock-exit.types";

type Actor = { roles: readonly Role[]; userId: string; name: string; hideMoney: boolean };
type Db = Prisma.TransactionClient;
const include = { lines: { orderBy: { id: "asc" } }, events: { orderBy: { at: "asc" } } } as const;
type ExitRecord = Prisma.StockExitGetPayload<{ include: typeof include }>;

function serialize(row: ExitRecord, hideMoney: boolean): StockExitRow {
  return {
    id: row.id, warehouse: row.warehouse as StockExitWarehouse, status: row.status as StockExitStatus,
    recipient: row.recipient, reason: row.reason, note: row.note, feedback: row.feedback,
    createdAt: Number(row.createdAt), exitDate: row.exitDate, deliveredTo: row.deliveredTo,
    deliveryNote: row.deliveryNote, version: row.version,
    lines: row.lines.map(({ price, exitId: _exitId, ...line }) => ({
      ...line, ...(!hideMoney ? { price: price === null ? null : Number(price) } : {}),
    })),
    events: row.events.map(({ exitId: _exitId, ...event }) => ({ ...event, at: Number(event.at) })),
  };
}

function canOperate(actor: Actor, warehouse: StockExitWarehouse) {
  return actor.roles.includes(warehouse === "raw" ? "production" : "depot");
}

function assertViewer(actor: Actor, warehouse: StockExitWarehouse) {
  if (!canOperate(actor, warehouse) && !actor.roles.includes("management")) {
    throw forbidden("دسترسی مشاهده درخواست‌های این انبار را ندارید.");
  }
}

async function transaction<T>(action: (db: Db) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(action, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) {
      throw conflict("وضعیت درخواست یا موجودی تغییر کرده است. دوباره تلاش کنید.");
    }
    throw error;
  }
}

function roundQty(qty: number) {
  return Math.round(qty * 1000) / 1000;
}

function totalByItem(lines: readonly { itemId: string; qty: number }[]) {
  const sums = new Map<string, number>();
  for (const line of lines) sums.set(line.itemId, roundQty((sums.get(line.itemId) ?? 0) + line.qty));
  return sums;
}

// Demo depot-manual.js reserves reviewed exits. The stock ledger remains the source of on-hand quantities.
async function shortages(db: Db, warehouse: StockExitWarehouse, lines: readonly Omit<StockExitRow["lines"][number], "id" | "price">[], ignoreExit?: string) {
  const totals = totalByItem(lines);
  const items = [...totals.keys()];
  const stock = await db.move.groupBy({ by: ["item"], where: { wh: warehouse, item: { in: items } }, _sum: { qty: true } });
  const onHand = new Map(stock.map((row) => [row.item, row._sum.qty ?? 0]));
  const reserved = new Map<string, number>();
  if (warehouse === "depot") {
    const [orders, exits] = await Promise.all([
      db.reservation.groupBy({ by: ["productId"], where: { productId: { in: items } }, _sum: { qty: true } }),
      db.stockExitLine.groupBy({
        by: ["itemId"],
        where: { itemId: { in: items }, exit: { warehouse, status: "approved", ...(ignoreExit ? { id: { not: ignoreExit } } : {}) } },
        _sum: { qty: true },
      }),
    ]);
    for (const row of orders) reserved.set(row.productId, row._sum.qty ?? 0);
    for (const row of exits) reserved.set(row.itemId, (reserved.get(row.itemId) ?? 0) + (row._sum.qty ?? 0));
  }
  const missingItems = lines.filter((line, index) => lines.findIndex(({ itemId }) => itemId === line.itemId) === index).flatMap((line) => {
    const available = roundQty(Math.max(0, (onHand.get(line.itemId) ?? 0) - (reserved.get(line.itemId) ?? 0)));
    const missing = roundQty((totals.get(line.itemId) ?? 0) - available);
    return missing > 0 ? [line.name + " · کسری " + missing + " " + line.unit] : [];
  });
  if (warehouse !== "depot" || missingItems.length) return missingItems;
  const exact = await Promise.all(lines.filter((line) => [line.model, line.color, line.grade].some((field) => typeof field === "string")).map(async (line) => {
    const variant = { model: line.model ?? "", color: line.color ?? "", grade: line.grade ?? "" };
    const [balance, holds] = await Promise.all([
      db.move.aggregate({ where: { wh: warehouse, item: line.itemId, ...variant }, _sum: { qty: true } }),
      db.stockExitLine.aggregate({ where: { itemId: line.itemId, ...variant, exit: { warehouse, status: "approved", ...(ignoreExit ? { id: { not: ignoreExit } } : {}) } }, _sum: { qty: true } }),
    ]);
    const missing = roundQty(line.qty - Math.max(0, (balance._sum.qty ?? 0) - (holds._sum.qty ?? 0)));
    return missing > 0 ? `${[line.name, variant.model, variant.color, variant.grade].filter(Boolean).join(" · ")} · کسری ${missing} ${line.unit}` : null;
  }));
  return exact.filter((entry): entry is string => entry !== null);
}

async function draftLines(db: Db, input: CreateStockExit) {
  const ids = input.lines.map(({ itemId }) => itemId);
  const items = input.warehouse === "raw"
    ? await db.material.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, unit: true } })
    : await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, unit: true } });
  const catalog = new Map(items.map((item) => [item.id, item]));
  return input.lines.map((line) => {
    const item = catalog.get(line.itemId);
    if (!item) throw badRequest("قلم انتخاب‌شده در کاتالوگ وجود ندارد.");
    if (input.warehouse === "depot" && ["عدد", "شاخه", "بسته", "متر طول قطعه"].includes(item.unit) && !Number.isInteger(line.qty)) {
      throw badRequest("کالا و مقدار معتبر با واحد همان کالا را وارد کنید.");
    }
    const { model, color, grade, ...amount } = line;
    return { ...amount, ...(input.warehouse === "depot" && [model, color, grade].some((field) => field !== undefined)
      ? { model: model ?? "", color: color ?? "", grade: grade ?? "" } : {}), name: item.name, unit: item.unit };
  });
}

export async function listStockExits(warehouse: StockExitWarehouse, actor: Actor) {
  assertViewer(actor, warehouse);
  const items = await prisma.stockExit.findMany({ where: { warehouse }, include, orderBy: { createdAt: "desc" } });
  return { items: items.map((row) => serialize(row, actor.hideMoney)) };
}

export async function createStockExit(input: CreateStockExit, actor: Actor) {
  if (!canOperate(actor, input.warehouse)) throw forbidden("دسترسی ثبت درخواست این انبار را ندارید.");
  return transaction(async (db) => {
    const lines = await draftLines(db, input);
    if (input.warehouse === "depot") {
      const missing = await shortages(db, "depot", lines);
      if (missing.length) throw badRequest(missing.join("، "));
    }
    const prefix = input.warehouse === "raw" ? "RX" : "DX";
    const ids = await db.stockExit.findMany({ where: { id: { startsWith: prefix + "-" } }, select: { id: true } });
    const at = BigInt(Date.now());
    const record = await db.stockExit.create({ data: {
      id: nextPrefixedId(prefix, ids.map(({ id }) => id)),
      warehouse: input.warehouse, recipient: input.recipient, reason: input.reason, note: input.note, createdAt: at,
      lines: { create: lines }, events: { create: { action: "ثبت درخواست", actor: actor.name, at } },
    }, include });
    return serialize(record, actor.hideMoney);
  });
}

export async function changeStockExit(id: string, command: ChangeStockExit, actor: Actor) {
  return transaction(async (db) => {
    const current = await db.stockExit.findUnique({ where: { id }, include });
    if (!current) throw notFound("درخواست خروج پیدا نشد.");
    const warehouse = current.warehouse as StockExitWarehouse;
    assertViewer(actor, warehouse);
    const manager = actor.roles.includes("management");
    const reviewing = command.action === "approve" || command.action === "return";
    if (reviewing ? !manager || actor.hideMoney : !canOperate(actor, warehouse)) {
      throw forbidden("دسترسی انجام این اقدام را ندارید.");
    }
    if (command.version !== current.version) throw conflict("درخواست تغییر کرده است. آخرین وضعیت را بررسی کنید.");
    const at = BigInt(Date.now());
    const data: Prisma.StockExitUpdateInput = { version: { increment: 1 } };
    let action: string;
    let note = "";
    switch (command.action) {
      case "resubmit": {
        if (warehouse !== command.draft.warehouse || (current.status !== "returned" && !(warehouse === "depot" && current.status === "approved"))) {
          throw conflict("درخواست قابل اصلاح نیست.");
        }
        const lines = await draftLines(db, command.draft);
        if (warehouse === "depot") {
          const missing = await shortages(db, warehouse, lines, id);
          if (missing.length) throw badRequest(missing.join("، "));
        }
        Object.assign(data, {
          recipient: command.draft.recipient, reason: command.draft.reason, note: command.draft.note,
          status: "pending", feedback: "", approvedAt: null, lines: { deleteMany: {}, create: lines },
        });
        action = "ارسال مجدد درخواست";
        break;
      }
      case "return":
        if (current.status !== "pending") throw conflict("درخواست در انتظار تأیید نیست.");
        data.status = "returned";
        data.feedback = command.feedback;
        note = command.feedback;
        action = "برگشت برای اصلاح";
        break;
      case "approve": {
        if (current.status !== "pending") throw conflict("درخواست در انتظار تأیید نیست.");
        if (command.prices.length !== current.lines.length || (warehouse === "raw" && !command.prices[0])) {
          throw badRequest("قیمت هر واحد را وارد کنید.");
        }
        const missing = warehouse === "depot" ? await shortages(db, warehouse, current.lines) : [];
        if (missing.length) {
          data.status = "returned";
          data.feedback = note = missing.join("، ");
          action = "برگشت برای اصلاح";
          break;
        }
        data.status = "approved";
        data.approvedAt = at;
        data.feedback = "";
        data.lines = { update: current.lines.map((line, index) => ({
          where: { id: line.id }, data: { price: typeof command.prices[index] === "number" ? BigInt(command.prices[index]) : null },
        })) };
        action = "تأیید درخواست";
        break;
      }
      case "deliver": {
        if (current.status !== "approved" || current.approvedAt === null) throw conflict("درخواست تأیید نشده است.");
        const today = instantToJalaliIso(Number(at));
        if (command.date > today || (warehouse === "raw" && command.date < instantToJalaliIso(Number(current.approvedAt)))) {
          throw badRequest("تاریخ خروج معتبر نیست.");
        }
        if (warehouse === "depot" && !command.deliveredTo) throw badRequest("نام تحویل‌گیرنده را وارد کنید.");
        const day = parseJalali(command.date);
        if (!day) throw badRequest("تاریخ خروج معتبر نیست.");
        const missing = await shortages(db, warehouse, current.lines, id);
        if (missing.length) throw badRequest("موجودی کافی نیست · " + missing.join("، "));
        await db.move.createMany({ data: current.lines.map((line, index) => ({
          id: "RC-" + id + "-" + index,
          wh: warehouse, item: line.itemId, qty: -line.qty, kind: warehouse === "raw" ? "use" : "out",
          ref: id, at: BigInt(jalaliToInstant(day)), byUserId: actor.userId, note: current.reason + " · " + current.recipient,
          ...(warehouse === "depot" && line.model !== null ? { model: line.model, color: line.color ?? "", grade: line.grade ?? "" } : {}),
        })) });
        Object.assign(data, {
          status: "delivered", exitDate: command.date, deliveredTo: command.deliveredTo || null, deliveryNote: command.note,
        });
        action = warehouse === "raw" ? "خروج ثبت شد" : "تحویل ثبت شد";
        break;
      }
      case "cancel":
        if (warehouse !== "depot" || !["pending", "returned", "approved"].includes(current.status)) {
          throw conflict("درخواست قابل لغو نیست.");
        }
        data.status = "cancelled";
        action = "لغو درخواست";
        break;
    }
    data.events = { create: { action, actor: actor.name, at, note } };
    const record = await db.stockExit.update({ where: { id, version: command.version }, data, include });
    return serialize(record, actor.hideMoney);
  });
}
