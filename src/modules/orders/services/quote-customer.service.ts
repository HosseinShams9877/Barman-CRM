import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { nextPrefixedId } from "@core/database";
import { badRequest, conflict, notFound } from "@core/errors";
import { createAccount } from "@modules/customers/services/account.service";
import { readContactRoles } from "@modules/customers/services/contact-roles.service";
import { createAccountSchema } from "@modules/customers/schemas/account.schema";
import { LEAD_SOURCES } from "@modules/leads/constants/lists";
import { orderOwnerScope } from "../lib/order-permissions";
import type { QuoteCustomer, QuoteCustomerInput, QuoteCustomerOptions } from "../schemas/quote-customer.schema";
import type { Actor } from "./order.service";

export async function quoteCustomerOptions(): Promise<QuoteCustomerOptions> {
  const [source, roles] = await Promise.all([
    prisma.list.findUnique({ where: { key: "sources" }, select: { items: true } }), readContactRoles(),
  ]);
  const sources = Array.isArray(source?.items) ? source.items.filter((value): value is string => typeof value === "string" && Boolean(value)) : LEAD_SOURCES;
  return { sources, roles };
}

export async function createQuoteCustomer(input: QuoteCustomerInput, actor: Actor): Promise<QuoteCustomer> {
  const options = await quoteCustomerOptions();
  if (!options.sources.includes(input.source)) throw badRequest("منبع ورود معتبر نیست.");
  if (input.role && !options.roles.includes(input.role)) throw badRequest("سمت مخاطب معتبر نیست.");
  const ownerScope = orderOwnerScope(actor);
  const accountInput = createAccountSchema.parse({ name: input.name, kind: "customer", partyKind: input.kind, city: input.city,
    phones: [{ number: input.phone }], contacts: [{ name: input.contact || input.name, role: input.role, phone: input.phone }] });
  try {
    return await prisma.$transaction(async (tx) => {
      const order = input.orderId ? await tx.order.findFirst({
        where: { id: input.orderId, ...(ownerScope ? { ownerId: ownerScope } : {}), stage: { lte: 5 }, status: "open" },
        select: { ownerId: true },
      }) : null;
      if (input.orderId && !order) throw notFound("این پرونده در دسترس نیست.");
      const ownerId = order?.ownerId ?? actor.userId;
      const contactOwner = await tx.accountContact.findFirst({ where: { phone: input.phone }, select: { account: { select: { name: true } } } });
      if (contactOwner) throw conflict(`این شماره برای «${contactOwner.account.name || "اکانت دیگر"}» ثبت شده؛ از فهرست انتخابش کنید.`);
      const account = await createAccount(accountInput, ownerId, tx);
      const existing = await tx.lead.findMany({ select: { id: true } });
      const leadId = nextPrefixedId("LD", existing.map(({ id }) => id));
      const now = Date.now();
      await tx.lead.create({ data: { id: leadId, accountId: account.id, stage: "opp", source: input.source,
        ownerId, line: input.line, createdAt: now, updatedAt: now,
        followups: { create: { at: now, kind: "created", result: "", note: `ورود سرنخ — ${input.source}`, byUserId: actor.userId } } } });
      return { id: account.id, name: account.name, leadId, contactId: account.contacts[0]!.id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) {
      const duplicate = await prisma.accountPhone.findFirst({ where: { number: input.phone }, include: { account: { select: { name: true } } } });
      if (duplicate) throw conflict(`این شماره برای «${duplicate.account.name || "اکانت دیگر"}» ثبت شده؛ از فهرست انتخابش کنید.`);
      throw conflict("اطلاعات مشتریان تغییر کرده است. دوباره تلاش کنید.");
    }
    throw error;
  }
}
