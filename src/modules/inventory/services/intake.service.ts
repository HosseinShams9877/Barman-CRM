import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict, forbidden, notFound } from "@core/errors";
import type { Role } from "@core/permissions";
import { z } from "zod";
import { addReservation } from "./reservation.service";
import { depotLocationSnapshot } from "./depot-location.service";
import { intakeReceiptLineSchema, intakeReportedLineSchema, type IntakeCommand, type IntakeLine, type IntakeSource, type IntakeVoucher, type ReceiptLine } from "../schemas/intake.schema";
import { inspectionImageError, inspectionImageLimit, inspectionImageUrl } from "../schemas/intake.schema";

type Warehouse = IntakeVoucher["warehouse"];
type Actor = { userId: string; roles: readonly Role[] };
type Db = Prisma.TransactionClient;
type Source = Omit<IntakeVoucher, "version" | "issues" | "receipts" | "lines"> & { lines: IntakeLine[] };
const included = { issues: { orderBy: { at: "desc" }, select: {
  id: true, status: true, category: true, note: true, at: true, decision: true,
  decisionNote: true, lines: true, allowed: true, photoType: true,
} }, receipts: { orderBy: { at: "desc" } } } as const;
type State = Prisma.InventoryIntakeGetPayload<{ include: typeof included }>;
const handoff = z.array(z.object({ productId: z.string(), qty: z.number(), color: z.string().optional() }));
const allowedSchema = z.array(z.object({ lineId: z.string(), qty: z.number() }));
const round = (qty: number) => Math.round(qty * 1000) / 1000;
const intakeId = (source: IntakeSource, id: string) => source + ":" + id;

function scope(warehouse: Warehouse, actor: Actor, write: "operator" | "manager" | "read" = "read") {
  const manager = actor.roles.includes("management");
  const operator = actor.roles.includes(warehouse === "raw" ? "production" : "depot");
  if (!(write === "manager" ? manager : write === "operator" ? operator : manager || operator)) {
    throw forbidden("دسترسی به عملیات دریافت این انبار را ندارید.");
  }
}

async function sourceVouchers(db: Db, warehouse: Warehouse, requested?: { source: IntakeSource; id: string }): Promise<Source[]> {
  const buys = requested && requested.source !== "buy" ? [] : await db.buy.findMany({
    where: { kind: warehouse === "raw" ? "raw" : "agency", status: { in: ["fin", "recv"] }, ...(requested ? { id: requested.id } : {}) },
    select: { id: true, invoiceNumber: true, status: true, createdAt: true, supplier: { select: { name: true } },
      items: { orderBy: { id: "asc" }, select: { id: true, qty: true, materialId: true, productId: true, material: { select: { name: true, unit: true } }, product: { select: { name: true, unit: true } } } } },
  });
  const rows = buys.map<Source>((buy) => ({
    id: buy.id, reference: buy.id, document: buy.invoiceNumber ?? buy.id, source: "buy", warehouse,
    at: Number(buy.createdAt), party: buy.supplier?.name ?? (warehouse === "raw" ? "—" : "نمایندگی"), closed: buy.status === "recv",
    lines: buy.items.flatMap((line) => {
      const itemId = warehouse === "raw" ? line.materialId : line.productId;
      const item = warehouse === "raw" ? line.material : line.product;
      return itemId && line.qty > 0 ? [{ id: line.id, itemId, name: item?.name ?? itemId, unit: item?.unit ?? "", qty: round(line.qty) }] : [];
    }),
  }));
  if (warehouse === "raw") return rows;

  const [jobs, handoffs] = await Promise.all([
    requested && requested.source !== "job" ? [] : db.job.findMany({
      where: { status: { in: ["sent", "done"] }, good: { gt: 0 }, ...(requested ? { id: requested.id } : {}) },
      select: { id: true, productId: true, product: { select: { name: true, unit: true } }, updatedAt: true, good: true, status: true },
    }),
    requested && requested.source !== "handoff" ? [] : db.orderHandoff.findMany({
      where: { ...(requested ? { id: requested.id } : {}), order: { status: { not: "cancelled" }, stage: { gte: 9 } } },
      select: { id: true, orderId: true, lines: true, at: true, order: { select: { stage: true } } },
    }),
  ]);
  rows.push(...jobs.map<Source>((job) => ({
    id: job.id, reference: job.id, document: job.id, source: "job", warehouse, at: Number(job.updatedAt),
    party: "تولید داخلی", closed: job.status !== "sent",
    lines: [{ id: job.id, itemId: job.productId, name: job.product.name, unit: job.product.unit, qty: round(job.good ?? 0) }],
  })));
  if (handoffs.length === 0) return rows;
  const catalog = await db.product.findMany({ select: { id: true, name: true, unit: true } });
  const prior = await db.move.findMany({
    where: { kind: "prod", ref: { in: handoffs.map((row) => row.orderId) } }, select: { id: true, ref: true },
  });
  const alreadyReceived = new Set(prior.filter((row) => !row.id.startsWith("intake-")).map((row) => row.ref));
  for (const row of handoffs) {
    const parsed = handoff.safeParse(row.lines);
    if (!parsed.success) continue;
    rows.push({
      id: row.id, reference: row.orderId, document: row.id, source: "handoff", warehouse, party: "تولید داخلی",
      at: Number(row.at), closed: row.order.stage > 9 || alreadyReceived.has(row.orderId),
      lines: parsed.data.map((line, index) => {
        const product = catalog.find((item) => item.id === line.productId);
        return { id: row.id + "-" + index, itemId: line.productId, name: product?.name ?? line.productId, unit: product?.unit ?? "", qty: round(line.qty), specs: line.color };
      }).filter((line) => line.qty > 0),
    });
  }
  return rows;
}

function parseList<T>(schema: z.ZodType<T>, value: unknown): T[] {
  const parsed = z.array(schema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

function toVoucher(source: Source, state?: State | null): IntakeVoucher {
  const receipts = (state?.receipts ?? []).map((row) => ({
    id: row.id, at: Number(row.at), lines: parseList(intakeReceiptLineSchema, row.lines),
  }));
  const lines = source.lines.map((line) => {
    const received = round(receipts.reduce((total, row) => total + row.lines.filter(({ lineId }) => lineId === line.id).reduce((sum, receipt) => sum + receipt.qty, 0), 0));
    return { ...line, received, remaining: round(Math.max(0, line.qty - received)) };
  });
  return {
    ...source, closed: source.closed || (state?.closed ?? false), version: state?.version ?? 0, lines, receipts,
    issues: (state?.issues ?? []).map((row) => ({
      id: row.id, status: row.status, category: row.category, note: row.note, at: Number(row.at),
      decision: row.decision, decisionNote: row.decisionNote, lines: parseList(intakeReportedLineSchema, row.lines),
      allowed: parseList(allowedSchema.element, row.allowed), hasPhoto: Boolean(row.photoType),
    })),
  };
}

export async function getInspectionImage(id: string, actor: Actor) {
  scope("raw", actor);
  const row = await prisma.intakeIssue.findFirst({
    where: { id, intake: { warehouse: "raw" } }, select: { photo: true, photoType: true },
  });
  if (!row?.photo || !row.photoType) throw notFound("عکس بازرسی پیدا نشد.");
  return { bytes: row.photo, type: row.photoType };
}

function inspectionImage(value: string) {
  const match = inspectionImageUrl.exec(value);
  if (!match?.[1] || !match[2]) throw badRequest(inspectionImageError);
  const [, photoType, encoded] = match;
  const photo = Buffer.from(encoded, "base64");
  const prefix = (bytes: number[], offset = 0) => bytes.every((byte, index) => photo[index + offset] === byte);
  const valid = photoType === "image/jpeg" ? prefix([255, 216, 255])
    : photoType === "image/png" ? prefix([137, 80, 78, 71, 13, 10, 26, 10])
      : prefix([82, 73, 70, 70]) && prefix([87, 69, 66, 80], 8);
  if (!valid || photo.length > inspectionImageLimit || photo.toString("base64") !== encoded) throw badRequest(inspectionImageError);
  return { photo: new Uint8Array(photo), photoType };
}

export async function listIntake(warehouse: Warehouse, actor: Actor) {
  scope(warehouse, actor);
  const [sources, states] = await Promise.all([
    sourceVouchers(prisma, warehouse),
    prisma.inventoryIntake.findMany({ where: { warehouse }, include: included }),
  ]);
  const indexed = new Map(states.map((state) => [state.id, state]));
  return { items: sources.filter((record) => record.lines.length > 0).map((row) => toVoucher(row, indexed.get(intakeId(row.source, row.id)))).sort((a, b) => b.at - a.at) };
}

async function recordReceipt(db: Db, record: IntakeVoucher, id: string, amounts: readonly { lineId: string; qty: number; locationId: string | null }[], close: boolean, actor: Actor) {
  const timestamp = BigInt(Date.now());
  const positive = amounts.filter((line) => line.qty > 0);
  const received = new Map(record.lines.map((line) => [line.id, line.received]));
  const lines: ReceiptLine[] = [];
  for (const entry of positive) {
    const original = record.lines.find((line) => line.id === entry.lineId);
    if (!original) throw badRequest("قلم حواله پیدا نشد.");
    if (record.warehouse === "depot" && !entry.locationId) throw badRequest("جایگاه هر قلم دریافتی را انتخاب کنید.");
    const place = entry.locationId ? await depotLocationSnapshot(db, entry.locationId) : undefined;
    await db.move.create({ data: {
      id: "intake-" + id + "-" + (record.version + 1) + "-" + lines.length,
      item: original.itemId, wh: record.warehouse, qty: entry.qty, kind: record.source === "handoff" ? "prod" : record.source,
      ref: record.reference, at: timestamp, byUserId: actor.userId, note: "رسید ورود " + record.document, ...place,
    } });
    if (record.source === "handoff") await addReservation(db, record.reference, original.itemId, entry.qty, Number(timestamp));
    lines.push({ lineId: entry.lineId, qty: entry.qty, locationName: place?.locationName ?? null });
    received.set(original.id, round(original.received + entry.qty));
  }
  if (lines.length) await db.intakeReceipt.create({ data: { intakeId: id, at: timestamp, lines } });
  const finished = close || record.lines.every((line) => (received.get(line.id) ?? 0) >= line.qty);
  if (finished) {
    if (record.source === "buy") {
      await db.buy.update({ where: { id: record.id, status: "fin" }, data: { status: "recv", rev: { increment: 1 }, updatedAt: timestamp } });
      await db.buyStatusLog.create({ data: { buyId: record.id, fromStatus: "fin", toStatus: "recv", at: timestamp, byUserId: actor.userId, note: "رسید انبار ثبت شد." } });
    }
    if (record.source === "job") await db.job.update({ where: { id: record.id, status: "sent" }, data: {
      status: "done", recvQty: round([...received.values()].reduce((sum,value) => sum + value,0)), recvAt: timestamp, updatedAt: timestamp,
    } });
  }
  if (record.source === "handoff" && lines.length) {
    await db.order.update({ where: { id: record.reference, stage: 9, status: "open" }, data: { updatedAt: timestamp } });
    await db.orderStageLog.create({ data: { orderId: record.reference, fromStage: 9, toStage: 9, note: "رسید ورود دپو ثبت شد · " + record.document, kind: "stage", byUserId: actor.userId, at: timestamp } });
  }
  return finished;
}

export async function changeIntake(command: IntakeCommand, actor: Actor) {
  scope(command.warehouse, actor, command.action === "decide" ? "manager" : "operator");
  try {
    return await prisma.$transaction(async (db) => {
      const [source] = await sourceVouchers(db, command.warehouse, command);
      if (!source || !source.lines.length) throw notFound("حواله پیدا نشد.");
      const id = intakeId(source.source, source.id);
      const state = await db.inventoryIntake.findUnique({ where: { id }, include: included });
      const record = toVoucher(source, state);
      if (record.closed || command.version !== record.version) throw conflict("وضعیت حواله تغییر کرده است.");
      if (!state) await db.inventoryIntake.create({ data: { id, source: command.source, reference: source.reference, warehouse: command.warehouse } });
      const current = record.issues[0];
      let closed = false;
      if (command.action === "inspect") {
        if (current && ["pending", "approved"].includes(current.status)) throw conflict("ابتدا مغایرت باز را تعیین تکلیف کنید.");
        const remaining = record.lines.filter((line) => line.remaining > 0);
        const entered = new Map(command.lines.map((line) => [line.lineId, line]));
        if (remaining.length !== command.lines.length || !remaining.every((line) => entered.has(line.id))) throw badRequest("مقدار همهٔ اقلام حواله را بررسی کنید.");
        const lines = remaining.map((line) => ({ ...entered.get(line.id)!, expected: line.remaining }));
        const different = lines.some((line) => line.qty !== line.expected || line.match !== "yes");
        if (command.photo && (command.warehouse !== "raw" || !different)) throw badRequest("عکس فقط برای مغایرت ورود مواد اولیه ثبت می‌شود.");
        if (different || command.category) {
          if (!command.note) throw badRequest("توضیح مغایرت را وارد کنید.");
          await db.intakeIssue.create({ data: {
            intakeId: id, category: command.category ?? (lines.some((line) => line.match === "item") ? "کالای متفاوت"
              : lines.some((line) => line.match === "unit") ? "مشخصات متفاوت" : lines.some((line) => line.qty < line.expected) ? "کسری" : "اضافه"),
            note: command.note, lines, at: BigInt(Date.now()), ...(command.photo ? inspectionImage(command.photo) : {}),
          } });
        } else closed = await recordReceipt(db, record, id, lines, false, actor);
      } else if (command.action === "decide") {
        if (!current || current.id !== command.issueId || current.status !== "pending") throw conflict("مغایرت در انتظار تصمیم نیست.");
        if (command.warehouse === "raw" && !command.note) throw badRequest("توضیح تصمیم را وارد کنید.");
        const approve = command.decision === "keep" || command.decision === "close";
        const allowed = command.warehouse === "raw" ? command.allowed : current.lines.map(({ lineId, qty }) => ({ lineId, qty }));
        if (approve && command.warehouse === "raw") {
          const indexed = new Map(allowed.map((line) => [line.lineId, line.qty]));
          const valid = indexed.size === current.lines.length && allowed.length === current.lines.length && current.lines.every((line) => {
            const qty = indexed.get(line.lineId);
            return qty !== undefined && qty <= (line.match === "yes" ? Math.min(line.qty, line.expected) : 0);
          });
          if (!valid || !allowed.some((line) => line.qty > 0)) throw badRequest("مقدار مجاز از اقلام مطابق و در محدودهٔ مقدار رسیده باشد.");
        }
        if (command.warehouse === "depot" && command.decision === "reject") throw badRequest("این تصمیم برای مغایرت دپو مجاز نیست.");
        await db.intakeIssue.update({ where: { id: current.id, status: "pending" }, data: {
          decision: command.decision, decisionNote: command.note, status: approve ? "approved" : command.decision === "reject" ? "resolved" : "returned",
          ...(approve ? { allowed } : {}),
        } });
        closed = command.decision === "reject";
      } else {
        if (!current || current.id !== command.issueId || current.status !== "approved") throw conflict("مغایرت برای ورود تأیید نشده است.");
        closed = await recordReceipt(db, record, id, current.allowed.map((line) => ({
          ...line, locationId: command.warehouse === "depot" ? command.places[line.lineId] ?? null : null,
        })), current.decision === "close", actor);
        await db.intakeIssue.update({ where: { id: current.id, status: "approved" }, data: { status: "resolved" } });
      }
      const updated = await db.inventoryIntake.update({ where: { id, version: command.version }, data: { closed, version: { increment: 1 } }, include: included });
      return toVoucher(source, updated);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2025","P2034"].includes(error.code)) throw conflict("حواله هم‌زمان تغییر کرده است. دوباره بررسی کنید.");
    throw error;
  }
}
