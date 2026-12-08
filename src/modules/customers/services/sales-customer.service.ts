import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { normalizePhone, toEnDigits } from "@core/formatting";
import { calcOrder, invoiceDates } from "@modules/orders/services/order.service";
import { readIssuedInvoice } from "@modules/orders/schemas/issued-invoice.schema";
import { getSettings } from "@modules/settings";
import { readContactRoles } from "./contact-roles.service";
import type { SalesCustomerCreate, SalesCustomerSave } from "../schemas/sales-customer.schema";
import { createAccount } from "./account.service";

function scope(ownerId: string | undefined, canViewOrders: boolean): Prisma.AccountWhereInput {
  return {
    kind: { not: "unknown" },
    ...(ownerId ? { OR: [{ ownerId }, ...(canViewOrders ? [{ orders: { some: { ownerId } } }] : [])] } : {}),
  };
}

const normalizeSearch = (value: string) => toEnDigits(value).toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک")
  .replace(/[\s‌]+/g, "").replace(/[–—−]/g, "-");

export async function listSalesCustomers(query: string, ownerId: string | undefined, canViewOrders: boolean) {
  const accounts = await prisma.account.findMany({
    where: scope(ownerId, canViewOrders),
    select: { id: true, name: true, invoiceNumber: true, kind: true, partyKind: true,
      phones: { select: { number: true } }, contacts: { select: { phone: true } } },
  });
  const needle = normalizeSearch(query);
  const phoneQuery = /^[+0-9()-]+$/.test(needle) ? needle.replace(/\D/g, "") : "";
  return accounts.flatMap((account) => {
    const phones = [...account.phones.map((entry) => entry.number), ...account.contacts.map((entry) => entry.phone)].filter(Boolean);
    const reference = account.invoiceNumber ?? account.id;
    if (needle && ![account.name, account.id, reference, ...phones].some((value) => normalizeSearch(value).includes(needle))
      && !(phoneQuery && phones.some((number) => normalizePhone(number).includes(phoneQuery)))) return [];
    return [{ id: account.id, name: account.name, kind: account.partyKind ?? account.kind, reference, phone: phones[0] ?? "" }];
  }).sort((first, second) => first.name.localeCompare(second.name, "fa"));
}

export async function readSalesCustomer(id: string, ownerId: string | undefined, canViewOrders: boolean) {
  const account = await prisma.account.findFirst({
    where: { id, ...scope(ownerId, canViewOrders) },
    select: { id: true, name: true, kind: true, partyKind: true, invoiceNumber: true, address: true, city: true, email: true, nid: true,
      updatedAt: true, phones: { select: { number: true } },
      contacts: { select: { id: true, name: true, role: true, phone: true } } },
  });
  if (!account) throw notFound("این پرونده مشتری در دسترس نیست.");
  const [orders, roles, settings] = await Promise.all([
    canViewOrders ? prisma.order.findMany({ where: { accountId: id, ownerId, status: { not: "cancelled" } }, include: { items: true } }) : [],
    readContactRoles(),
    getSettings(),
  ]);
  const documents = orders.flatMap((order) => {
    const version = readIssuedInvoice(order.issuedInvoice);
    const dates = invoiceDates(order, version);
    if (!order.issuedInvoice && !dates.confirmedAt && order.stage < 2) return [];
    const tab = order.status === "done" ? "closed" : dates.confirmedAt ? "active" : "quotes";
    const date = tab === "active" ? dates.confirmedAt : tab === "closed" ? dates.deliveredAt || Number(order.updatedAt) : dates.issuedAt;
    return [{ id: order.id, date, tab, stage: order.stage, delivered: Boolean(dates.deliveredAt),
      total: version?.calc.total ?? calcOrder(order.items, { ...order, vat: settings.vat }).total }];
  }).sort((first, second) => (second.date ?? 0) - (first.date ?? 0));
  return {
    account: { ...account, kind: account.partyKind ?? account.kind, reference: account.invoiceNumber ?? account.id, updatedAt: Number(account.updatedAt) },
    documents,
    roles,
  };
}

export async function saveSalesCustomer(input: SalesCustomerSave, ownerId: string | undefined, canViewOrders: boolean) {
  const { id, phones, contacts, updatedAt, kind, ...values } = input;
  const stale = () => conflict("اطلاعات در پنجره دیگری تغییر کرده است. فرم را دوباره باز کنید.");
  try {
    return await prisma.$transaction(async (db) => {
      const account = await db.account.findFirst({ where: { id, ...scope(ownerId, canViewOrders) },
        select: { updatedAt: true, contacts: { select: { id: true, role: true } }, phones: { select: { number: true } } } });
      if (!account) throw notFound("این پرونده مشتری در دسترس نیست.");
      if (account.updatedAt !== BigInt(updatedAt)) throw stale();
      const prior = new Map(account.contacts.map((contact) => [contact.id, contact.role]));
      const ids = contacts.flatMap((contact) => contact.id ? [contact.id] : []);
      if (new Set(ids).size !== ids.length || ids.some((contactId) => !prior.has(contactId))) throw stale();
      const roles = await readContactRoles(db);
      if (contacts.some((contact) => contact.role && !roles.includes(contact.role) && prior.get(contact.id ?? "") !== contact.role)) {
        throw badRequest("سمت مخاطب معتبر نیست.");
      }
      const numbers = [...new Set([...phones, ...contacts.map((contact) => contact.phone)].filter(Boolean))];
      if (numbers.length) {
        const [phoneOwner, contactOwner] = await Promise.all([
          db.accountPhone.findFirst({ where: { number: { in: numbers }, accountId: { not: id } }, select: { id: true } }),
          db.accountContact.findFirst({ where: { phone: { in: numbers }, accountId: { not: id } }, select: { id: true } }),
        ]);
        if (phoneOwner || contactOwner) throw conflict("این شماره در پرونده مشتری دیگری ثبت شده است.");
      }
      const nextPhones = phones.length ? phones : numbers;
      const knownPhones = new Set(account.phones.map((phone) => phone.number));
      await db.account.update({ where: { id, updatedAt: BigInt(updatedAt) }, data: {
        ...values,
        partyKind: kind,
        updatedAt: BigInt(Math.max(Date.now(), updatedAt + 1)),
        phones: { deleteMany: { number: { notIn: nextPhones } },
          create: nextPhones.filter((number) => !knownPhones.has(number)).map((number) => ({ number })) },
        contacts: { deleteMany: { id: { notIn: ids } },
          create: contacts.filter((contact) => !contact.id).map(({ name, role, phone }) => ({ name, role, phone })),
          update: contacts.flatMap(({ id, name, role, phone }) => id ? [{ where: { id }, data: { name, role, phone } }] : []) },
      } });
      return { id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2025", "P2034"].includes(error.code)) throw stale();
    throw error;
  }
}

/** ثبت مشتری جدید توسط مالی؛ دست‌کم یک شماره معتبر لازم است. */
export async function createSalesCustomer(input: SalesCustomerCreate, ownerId: string) {
  const numbers = [...new Set([...input.phones, ...input.contacts.map((contact) => contact.phone)].filter(Boolean))];
  if (!numbers.length) throw badRequest("حداقل یک شماره معتبر وارد کنید.");
  const phones = (input.phones.length ? input.phones : numbers).map((number) => ({ kind: "", number }));
  const account = await createAccount({
    name: input.name, kind: "customer", partyKind: input.kind, active: true, address: input.address, city: input.city,
    email: input.email, nid: input.nid, note: "", phones, contacts: input.contacts.map(({ name, role, phone }) => ({ name, role, phone })),
  }, ownerId);
  return { id: account.id };
}
