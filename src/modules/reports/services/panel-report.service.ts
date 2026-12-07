import { prisma } from "@core/database/client";
import type { Prisma } from "@prisma/client";
import { addDays, diffDays, instantToJalaliIso, jalaliToInstant, parseJalali } from "@core/calendar";
import { calcOrder } from "@modules/orders/services/order.service";
import { recordedInvoiceProfit } from "@modules/orders/lib/invoiceProfit";
import { readIssuedInvoice } from "@modules/orders/schemas/issued-invoice.schema";
import { getSettings } from "@modules/settings";
import { listOpenReceivableObligations } from "@modules/finance/services/accounting.service";
import { LEAD_STAGES } from "@modules/leads/constants/STAGE";

export async function leadTeamReport(line?: string, owner?: string) {
  const [users, groups] = await Promise.all([
    prisma.user.findMany({
      where: { off: false, pending: false, ...(owner ? { id: owner } : {}),
        roles: { some: { OR: [{ roleKey: { in: ["sales", "salesManager"] } }, { role: { base: { in: ["sales", "salesManager"] } } }] } } },
      select: { id: true, name: true, displayName: true }, orderBy: { name: "asc" },
    }),
    prisma.lead.groupBy({ by: ["ownerId", "stage"], where: { ...(line ? { line } : {}), ...(owner ? { ownerId: owner } : {}) }, _count: { _all: true } }),
  ]);
  return users.map((user) => {
    const own = groups.filter((row) => row.ownerId === user.id);
    return { id: user.id, name: user.displayName ?? user.name,
      counts: LEAD_STAGES.map((stage) => own.find((row) => row.stage === stage.key)?._count._all ?? 0),
      total: own.reduce((sum, row) => sum + row._count._all, 0),
    };
  });
}

export async function profitReport(from: string, to: string) {
  const first = parseJalali(from)!;
  const last = parseJalali(to)!;
  const start = jalaliToInstant(first);
  const end = jalaliToInstant(addDays(last, 1));
  const [rows, expenses, payroll, { vat }] = await Promise.all([
    prisma.order.findMany({
      where: { status: { not: "cancelled" }, agreed: { path: ["t"], gte: start, lt: end } },
      include: { items: true },
    }),
    prisma.txn.findMany({
      where: { direction: "expense", at: { gte: from, lte: to }, amount: { gt: 0 }, NOT: { id: { startsWith: "payroll-" } },
        OR: [{ kind: "حقوق پرسنل" }, { kind: "payroll" }, { kind: { startsWith: "هزینه — " } }] },
      select: { kind: true, at: true, amount: true },
    }),
    prisma.payrollRecord.findMany({ where: { end: { gte: from, lte: to }, net: { gt: 0n } }, select: { end: true, net: true } }),
    getSettings(),
  ]);
  const invoices = rows.flatMap((row) => {
    const agreed = row.agreed;
    if (!agreed || typeof agreed !== "object" || Array.isArray(agreed) || typeof agreed.t !== "number") return [];
    const revenue = readIssuedInvoice(row.issuedInvoice)?.calc.net ?? calcOrder(row.items, { ...row, vat }).net;
    return [{ date: instantToJalaliIso(agreed.t), ...recordedInvoiceProfit(row, revenue) }];
  });
  const known = invoices.filter((row) => row.net !== null);
  const missing = invoices.length - known.length;
  const event = new Map<string, number>();
  const addEvent = (date: string, amount: number) => { event.set(date, (event.get(date) ?? 0) + amount); };
  let salary = 0;
  let other = 0;
  for (const record of payroll) {
    const amount = Number(record.net);
    salary += amount;
    if (!missing) addEvent(record.end, -amount);
  }
  for (const row of expenses) {
    if (["حقوق پرسنل", "هزینه — حقوق پرسنل", "هزینه — حقوق", "payroll"].includes(row.kind)) salary += row.amount;
    else other += row.amount;
    if (!missing) addEvent(row.at, -row.amount);
  }
  for (const row of known) addEvent(row.date, row.net ?? 0);
  const gross = known.reduce((sum, row) => sum + (row.gross ?? 0), 0);
  const net = known.reduce((sum, row) => sum + (row.net ?? 0), 0);
  return {
    sales: invoices.reduce((sum, row) => sum + row.revenue, 0), gross,
    net: missing ? net : net - salary - other, missing, calculable: known.length > 0 || invoices.length === 0,
    cost: known.reduce((sum, row) => sum + (row.cost ?? 0), 0), direct: known.reduce((sum, row) => sum + row.expense, 0), salary, other,
    trend: [...event.entries()].sort(([a], [b]) => a.localeCompare(b)),
  };
}

export async function financeFollowupReport(owner?: string, forToday = false, db: Prisma.TransactionClient = prisma) {
  const today = parseJalali(instantToJalaliIso(Date.now()))!;
  const obligations = await listOpenReceivableObligations(owner, db);
  const rows = obligations.flatMap((row) => {
    const due = parseJalali(row.due);
    if (!due || !row.due) return [];
    const days = diffDays(today, due);
    if (forToday ? days !== 0 : days === 0 || days > 2) return [];
    return [{ row, days, due: row.due }];
  });
  const ids = [...new Set(rows.map(({ row }) => row.documentId))];
  if (!ids.length) return [];
  const orders = await db.order.findMany({
    where: { id: { in: ids }, ownerId: owner, status: { not: "cancelled" } },
    select: { id: true, saleNumber: true, invoiceNumber: true, contactId: true, owner: { select: { id: true, name: true, displayName: true } },
      account: { select: { name: true, phones: { select: { number: true }, take: 1 }, contacts: { select: { id: true, name: true, role: true, phone: true } } } },
      financeFollowups: { orderBy: { at: "desc" }, select: { receivableId: true, result: true, promiseAt: true, nextAt: true, at: true } },
    },
  });
  const byId = new Map(orders.map((row) => [row.id, row]));
  return rows.flatMap(({ row, days, due }) => {
    const order = byId.get(row.documentId);
    if (!order) return [];
    const id = row.transactions.find((receipt) => receipt.kind === "cheque")?.id ?? row.key.slice(`rec:${order.id}:`.length);
    const latest = order.financeFollowups.find((item) => item.receivableId === id);
    const contact = order.account?.contacts.find((entry) => entry.id === order.contactId);
    return [{ id, orderId: order.id, account: order.account?.name ?? "مشتری ثبت‌نشده", due, days, amount: row.remaining,
      latest: latest ? { ...latest, at: Number(latest.at) } : undefined,
      phone: contact?.phone || order.account?.contacts.find(({ phone }) => phone)?.phone || order.account?.phones[0]?.number || "",
      contacts: order.account?.contacts.filter(({ name }) => name) ?? [],
      reference: order.saleNumber ?? order.invoiceNumber ?? order.id, ownerId: order.owner?.id ?? "", owner: order.owner?.displayName ?? order.owner?.name ?? "—" }];
  }).sort((a, b) => a.due.localeCompare(b.due));
}

export async function financeFollowupOwners() {
  const users = await prisma.user.findMany({
    where: { off: false, pending: false, roles: { some: { OR: [{ roleKey: "sales" }, { role: { base: "sales" } }] } } },
    select: { id: true, name: true, displayName: true },
    orderBy: { name: "asc" },
  });
  return users.map((user) => ({ id: user.id, name: user.displayName ?? user.name }));
}
export type PanelProfit = Awaited<ReturnType<typeof profitReport>>;
export type PanelLeadRow = Awaited<ReturnType<typeof leadTeamReport>>[number];
export type PanelDueRow = Awaited<ReturnType<typeof financeFollowupReport>>[number];
