import { prisma } from "@core/database/client";
import { forbidden, notFound, badRequest, conflict } from "@core/errors";
import { getLeadCols } from "@modules/admin/services/leadcols.service";
import { getLeadIntakeOptions, type LeadListScope } from "./lead.service";
import type { LeadStageKey } from "../constants/STAGE";

/** Demo lead-core.js autoSub/subOf; custom positions use List records, no schema change. */
export function automaticColumn(stage: string, result: string | null, orderStage?: number): string {
  if (stage === "raw") return result === null ? "new" : /پاسخ نداد|بی.پاسخ|مشغول/.test(result) ? "retry" : "talk";
  if (stage === "pf") return !orderStage || orderStage <= 3 ? "inside" : orderStage === 4 ? "sent" : "pay";
  return ({ "کاتالوگ / نمونه خواست": "sample", "بازدید یا جلسه هماهنگ شد": "visit", "پیش‌فاکتور خواست": "ready", "متراژ و نیاز مشخص شد": "ready" } as Record<string,string>)[result ?? ""] ?? "talk";
}

const labelKey = (userId: string, stage: string) => `lead-labels:${userId}:${stage}`;

export async function getLeadBoard(scope: LeadListScope, salesPanel = false) {
  const [defaultColumns, leads, positions, labels, intakeOptions, owners] = await Promise.all([
    getLeadCols(),
    prisma.lead.findMany({
      where: scope.restrictToOwner ? { ownerId: scope.userId } : {},
      include: {
        account: { select: { name: true, phones: { select: { number: true } }, contacts: { select: { name: true, phone: true } } } },
        followups: { where: { kind: { in: salesPanel ? ["note", "reminder", "in"] : ["note", "reminder"] } }, orderBy: { at: "desc" } },
        orders: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, stage: true, invoiceNumber: true } },
        interest: { select: { product: { select: { name: true } } } },
      },
    }),
    prisma.list.findMany({ where: { key: { startsWith: "lead-position:" } } }),
    salesPanel ? prisma.list.findMany({ where: { key: { in: [labelKey(scope.userId, "raw"), labelKey(scope.userId, "opp")] } } }) : [],
    salesPanel ? getLeadIntakeOptions() : null,
    salesPanel && !scope.restrictToOwner ? prisma.user.findMany({
      where: { roles: { some: { OR: [{ roleKey: "sales" }, { role: { base: "sales" } }] } } },
      select: { id: true, name: true, displayName: true }, orderBy: { name: "asc" },
    }) : [],
  ]);
  const columns = defaultColumns.map((column) => {
    const stored = labels.find((entry) => entry.key === labelKey(scope.userId, column.stage))?.items;
    const label = stored && typeof stored === "object" && !Array.isArray(stored) ? stored[column.key] : null;
    return typeof label === "string" ? { ...column, label } : column;
  });
  return { columns, sources: intakeOptions?.sources ?? null, contactRoles: intakeOptions?.roles ?? [],
    owners: owners.map(({ id, name, displayName }) => ({ id, name: displayName ?? name })),
    records: leads.map((l) => {
    const calls = l.followups.filter((entry) => entry.kind === "note");
    const last = calls[0];
    const next = l.followups.find((entry) => entry.nextAt);
    const order = l.orders[0];
    const config = columns.filter((c) => c.stage === l.stage);
    const manual = positions.find((p) => p.key === `lead-position:${l.id}:${l.stage}`);
    const value = manual?.items;
    const key = value && typeof value === "object" && !Array.isArray(value) && typeof value.key === "string" ? value.key : null;
    const auto = automaticColumn(l.stage, last?.result ?? null, order?.stage);
    const override = key && config.some((c) => c.key === key) && (l.stage === "pf" || !last || Number(manual?.updatedAt) >= Number(last.at));
    return { id: l.id, column: override ? key : config.some((c) => c.key === auto) ? auto : config[0]?.key ?? "",
      tries: calls.length, lastResult: last?.result ?? "", lastNote: last?.note ?? "", lastAt: last ? Number(last.at) : null,
      orderId: order?.id ?? null, orderStage: order?.stage ?? null, products: l.interest.map((i) => i.product.name),
      ...(salesPanel ? { panel: {
        account: l.account, ownerId: l.ownerId, line: l.line, stage: l.stage, source: l.source, updated: Number(l.updatedAt), note: l.note,
        orderNumber: order?.invoiceNumber ?? order?.id ?? "", nextAt: next?.nextAt ?? null,
        nextAction: next?.nextAction ?? "", nextTime: next?.nextTime ?? "",
      } } : {}),
    };
  }) };
}

export async function setLeadColumn(id: string, stage: LeadStageKey, column: string, scope: LeadListScope,
  movement?: { event: string; reason: string; from: string; revision: number }) {
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw notFound("سرنخ پیدا نشد.");
  if (scope.restrictToOwner && lead.ownerId !== scope.userId) throw forbidden("دسترسی به این سرنخ ندارید.");
  const columns = (await getLeadCols()).filter((entry) => entry.stage === stage);
  const destination = columns.find((entry) => entry.key === column);
  if (lead.stage !== stage || !destination) throw badRequest("ستون با مرحله سرنخ مطابقت ندارد.");
  const key = `lead-position:${id}:${stage}`;
  const now = Date.now();
  const placement = { where: { key }, create: { key, items: { key: column }, updatedAt: now, rev: 0 },
    update: { items: { key: column }, updatedAt: now, rev: { increment: 1 } } };
  if (!movement) {
    await prisma.list.upsert(placement);
    return { id, column };
  }
  const origin = columns.find((entry) => entry.key === movement.from);
  if (!origin || origin.key === destination.key) throw badRequest("کارت در همین ستون قرار دارد.");
  if (lead.updatedAt !== BigInt(movement.revision)) throw conflict("وضعیت سرنخ تغییر کرده است.");
  await prisma.$transaction(async (db) => {
    const changed = await db.lead.updateMany({ where: { id, stage, updatedAt: lead.updatedAt,
      ...(scope.restrictToOwner ? { ownerId: scope.userId } : {}) },
      data: { updatedAt: BigInt(Math.max(now, Number(lead.updatedAt) + 1)) } });
    if (!changed.count) throw conflict("وضعیت سرنخ تغییر کرده است.");
    await db.leadFollowup.create({ data: { leadId: id, byUserId: scope.userId, kind: "move", result: movement.event,
      note: origin.label + " ← " + destination.label + " · " + movement.reason, at: now } });
    await db.list.upsert(placement);
  });
  return { id, column };
}

export async function saveSalesLeadLabels(userId: string, stage: "raw" | "opp", names: string[]) {
  const columns = (await getLeadCols()).filter((column) => column.stage === stage);
  if (columns.length !== names.length || new Set(names).size !== names.length) {
    throw badRequest("برای هر ستون یک نام متفاوت وارد کنید.");
  }
  const key = labelKey(userId, stage);
  const items = Object.fromEntries(columns.map((column, index) => [column.key, names[index]]));
  const time = Date.now();
  await prisma.list.upsert({ where: { key }, create: { key, items, updatedAt: time, rev: 0 },
    update: { items, updatedAt: time, rev: { increment: 1 } } });
  return { names };
}
