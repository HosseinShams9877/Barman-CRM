import { prisma } from "@core/database/client";
import { Prisma } from "@prisma/client";
import { badRequest, conflict, forbidden, notFound } from "@core/errors";
import { formatPhoneFa } from "@core/formatting";
import { readContactRoles } from "@modules/customers/services/contact-roles.service";
import type { z } from "zod";
import { financeFollowupReport } from "@modules/reports/services/panel-report.service";
import type { financeFollowupSchema } from "../schemas/followup.schema";

export async function listFinanceFollowups(orderId: string, receivableId: string, owner?: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { ownerId: true } });
  if (!order) throw notFound("فاکتور پیدا نشد.");
  if (owner && order.ownerId !== owner) throw forbidden();
  return (await prisma.financeFollowup.findMany({ where: { orderId, receivableId }, orderBy: { at: "desc" } }))
    .map((row) => ({ ...row, at: Number(row.at) }));
}

export async function saveFinanceFollowup(input: z.output<typeof financeFollowupSchema>, userId: string, actor: string) {
  const { contactId, newContact, ...data } = input;
  const stale = () => conflict("ذخیره نتیجه انجام نشد. وضعیت سررسید را بررسی کنید.");
  try {
    return await prisma.$transaction(async (db) => {
      const current = (await financeFollowupReport(userId, true, db)).find((row) => row.id === data.receivableId && row.orderId === data.orderId);
      if (!current) throw stale();
      let contact = current.contacts.find((entry) => entry.id === contactId);
      if (contactId && !contact) throw conflict("مخاطب انتخاب‌شده دیگر در پرونده نیست. فرم را دوباره باز کنید.");
      if (newContact) {
        const order = await db.order.findUnique({ where: { id: data.orderId }, select: { accountId: true, account: { select: { updatedAt: true } } } });
        if (!order?.accountId) throw notFound("پروندهٔ مشتری پیدا نشد.");
        const accountId = order.accountId;
        const roles = await readContactRoles(db);
        if (!roles.includes(newContact.role)) throw badRequest("سمت مخاطب را وارد کنید.");
        const [phoneOwner, contactOwner] = await Promise.all([
          db.accountPhone.findFirst({ where: { number: newContact.phone, accountId: { not: accountId } }, select: { id: true } }),
          db.accountContact.findFirst({ where: { phone: newContact.phone, accountId: { not: accountId } }, select: { id: true } }),
        ]);
        if (phoneOwner || contactOwner) throw conflict("این شماره در پروندهٔ مشتری دیگری ثبت شده است.");
        contact = current.contacts.find((entry) => entry.name === newContact.name && entry.role === newContact.role && entry.phone === newContact.phone);
        if (!contact) {
          contact = await db.accountContact.create({ data: { ...newContact, accountId } });
          await db.account.update({ where: { id: accountId }, data: { updatedAt: BigInt(Math.max(Date.now(), Number(order.account?.updatedAt ?? 0n) + 1)) } });
        }
      }
      const summary = contact ? [contact.name, contact.role, formatPhoneFa(contact.phone)].filter(Boolean).join(" · ") : "";
      return db.financeFollowup.create({ data: { ...data, contact: summary, actor, at: Date.now() }, select: { id: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw stale();
    throw error;
  }
}
export type FinanceFollowupRow = Awaited<ReturnType<typeof listFinanceFollowups>>[number];
