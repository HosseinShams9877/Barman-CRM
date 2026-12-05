import { prisma } from "@core/database/client";
import { conflict, forbidden, notFound } from "@core/errors";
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
  const current = (await financeFollowupReport(userId, true)).some((row) => row.id === input.receivableId && row.orderId === input.orderId);
  if (!current) throw conflict("این سررسید دیگر در فهرست پیگیری امروز نیست.");
  const created = await prisma.financeFollowup.create({ data: { ...input, actor, at: Date.now() }, select: { id: true } });
  return created;
}
export type FinanceFollowupRow = Awaited<ReturnType<typeof listFinanceFollowups>>[number];
