import { Prisma } from "@prisma/client";
import { nextPrefixedId } from "@core/database";
import { prisma } from "@core/database/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { normalizePhone } from "@core/formatting";
import { readContactRoles } from "@modules/customers/services/contact-roles.service";
import { releaseReservations } from "@modules/inventory/services/reservation.service";
import { canCancelOrder, orderOwnerScope } from "@modules/orders/lib/order-permissions";
import type { Actor } from "@modules/orders/services/order.service";
import { LOST_REASONS } from "../constants/lists";
import type { SalesLeadAction } from "../schemas/sales-lead-action.schema";
import { ownerNamesByUserId } from "./lead.service";

const scopeWhere = (id: string, ownerId?: string) => ({ id, ...(ownerId ? { ownerId } : {}) });

async function readOptions(db: Prisma.TransactionClient) {
  const records = await db.list.findMany({ where: { key: { in: ["projects", "lost"] } }, select: { key: true, items: true } });
  const items = (key: string, defaults: readonly string[] = []) => {
    const list = records.find((entry) => entry.key === key)?.items;
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string" && !!item) : defaults;
  };
  return { projects: items("projects"), lostReasons: items("lost", LOST_REASONS) };
}

export async function getSalesLeadDialog(id: string, actor: Actor, ownerId?: string) {
  const orderOwner = orderOwnerScope(actor);
  const lead = await prisma.lead.findFirst({
    where: scopeWhere(id, ownerId),
    include: {
      account: { select: { name: true, city: true, partyKind: true,
        contacts: { orderBy: { id: "asc" }, take: 1, select: { name: true, role: true, phone: true } },
        phones: { take: 1, select: { number: true } } } },
      followups: { orderBy: [{ at: "desc" }, { id: "desc" }] },
      orders: { where: orderOwner ? { ownerId: orderOwner } : {}, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true } },
    },
  });
  if (!lead) throw notFound("سرنخ مورد نظر پیدا نشد.");
  const [options, roles, products, owners] = await Promise.all([
    readOptions(prisma), readContactRoles(),
    lead.stage === "raw" ? prisma.product.findMany({ where: { line: lead.line, active: true },
      orderBy: [{ code: "asc" }, { id: "asc" }], select: { id: true, name: true } }) : [],
    ownerNamesByUserId(lead.followups.flatMap(({ byUserId }) => byUserId ? [byUserId] : [])),
  ]);
  const contact = lead.account?.contacts[0];
  return {
    name: lead.account?.name ?? "", phone: normalizePhone(lead.account?.phones[0]?.number ?? contact?.phone),
    kind: lead.account?.partyKind, contact, city: lead.account?.city ?? "", stage: lead.stage,
    source: lead.source, note: lead.note, project: lead.project, area: lead.area, amount: lead.amount,
    probability: lead.probability, orderId: lead.orders[0]?.id, ...options, roles, products,
    history: lead.followups.map(({ id, at, byUserId, kind, result, note }) => ({ id, at: Number(at), author: byUserId ? owners.get(byUserId) : undefined, kind, result, note })),
  };
}

export async function applySalesLeadAction(id: string, action: SalesLeadAction, actor: Actor, ownerId?: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findFirst({ where: scopeWhere(id, ownerId), include: {
        account: { include: { phones: { take: 1 } } },
        orders: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1 },
      } });
      if (!lead) throw notFound("سرنخ مورد نظر پیدا نشد.");
      const now = Date.now();
      if (action.action === "lost") {
        if (!["raw", "opp", "pf"].includes(lead.stage)) throw conflict("وضعیت سرنخ تغییر کرده است.");
        const { lostReasons } = await readOptions(tx);
        if (!lostReasons.includes(action.reason)) throw badRequest("دلیل را انتخاب کنید.");
        const order = lead.orders[0];
        if (order && canCancelOrder(order, actor.roles, actor.userId)) {
          const reason = `مشتری نخرید: ${action.reason}`;
          await tx.order.update({ where: { id: order.id }, data: { status: "cancelled", cancelReason: reason, updatedAt: now } });
          await releaseReservations(tx, order.id);
          await tx.orderStageLog.create({ data: { orderId: order.id, fromStage: order.stage, toStage: order.stage,
            byUserId: actor.userId, at: now, kind: "cancel", note: reason } });
        }
        await tx.lead.update({ where: { id }, data: { stage: "lost", lostFrom: lead.stage,
          lostReason: action.reason, lostNote: action.note, updatedAt: now,
          followups: { create: { at: now, byUserId: actor.userId, kind: "lost", note: action.reason } } } });
        return { id, stage: "lost" as const };
      }

      if (lead.stage !== "raw") throw conflict("وضعیت سرنخ تغییر کرده است.");
      const [roles, { projects }, products] = await Promise.all([
        readContactRoles(tx), readOptions(tx), tx.product.findMany({ where: { id: { in: action.interest }, line: lead.line, active: true }, select: { id: true } }),
      ]);
      const existingContact = lead.account && await tx.accountContact.findFirst({
        where: { accountId: lead.account.id, name: action.contact }, orderBy: { id: "asc" },
      });
      const firstContact = lead.account && await tx.accountContact.findFirst({ where: { accountId: lead.account.id }, orderBy: { id: "asc" } });
      if (!roles.includes(action.role) && action.role !== firstContact?.role) throw badRequest("سمت مخاطب معتبر نیست.");
      if (action.project && !projects.includes(action.project) && action.project !== lead.project) throw badRequest("نوع پروژه معتبر نیست.");
      if (products.length !== new Set(action.interest).size) throw badRequest("محصول موردنظر معتبر نیست.");
      const customerValues = { name: action.name, partyKind: action.kind, city: action.city, updatedAt: now };
      let accountId = lead.accountId;
      if (lead.account) {
        await tx.account.update({ where: { id: lead.account.id }, data: { ...customerValues,
          ...(lead.account.kind === "unknown" ? { kind: "customer" } : {}) } });
      } else {
        const ids = await tx.account.findMany({ select: { id: true } });
        accountId = nextPrefixedId("AC", ids.map(({ id }) => id));
        await tx.account.create({ data: { ...customerValues, id: accountId, kind: "customer", ownerId: lead.ownerId, createdAt: now } });
      }
      if (!accountId) throw conflict("حساب مشتری پیدا نشد.");
      if (existingContact) {
        await tx.accountContact.update({ where: { id: existingContact.id }, data: { role: action.role } });
      } else {
        await tx.accountContact.create({ data: { accountId, name: action.contact, role: action.role, phone: lead.account?.phones[0]?.number ?? "" } });
      }
      await tx.lead.update({ where: { id }, data: { accountId, stage: "opp", project: action.project, area: action.area,
        amount: action.value, probability: action.prob, updatedAt: now,
        interest: { deleteMany: {}, create: products.map(({ id: productId }) => ({ productId })) },
        followups: { create: { at: now, byUserId: actor.userId, kind: "stage", note: `شناسایی شد: ${action.name}` } } } });
      return { id, stage: "opp" as const };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      throw conflict("داده‌ها تغییر کرده‌اند. دوباره تلاش کنید.");
    }
    throw error;
  }
}
