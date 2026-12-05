import { prisma } from "@core/database/client";
import { addDays, diffDays, instantToJalaliIso, jalaliToInstant, parseJalali } from "@core/calendar";
import { calcOrder } from "@modules/orders/services/order.service";
import { recordedInvoiceProfit } from "@modules/orders/lib/invoiceProfit";
import { getSettings } from "@modules/settings";
import { listReceivables } from "@modules/finance/services/receivable.service";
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
  const [rows, expenses, { vat }] = await Promise.all([
    prisma.order.findMany({
      where: { status: { not: "cancelled" }, agreed: { path: ["t"], gte: start, lt: end } },
      include: { items: true },
    }),
    prisma.txn.findMany({
      where: { direction: "expense", at: { gte: from, lte: to }, amount: { gt: 0 },
        OR: [{ kind: "حقوق پرسنل" }, { kind: "payroll" }, { kind: { startsWith: "هزینه — " } }] },
      select: { kind: true, at: true, amount: true },
    }),
    getSettings(),
  ]);
  const invoices = rows.flatMap((row) => {
    const agreed = row.agreed;
    if (!agreed || typeof agreed !== "object" || Array.isArray(agreed) || typeof agreed.t !== "number") return [];
    const revenue = calcOrder(row.items, { ...row, vat }).net;
    return [{ date: instantToJalaliIso(agreed.t), ...recordedInvoiceProfit(row, revenue) }];
  });
  const known = invoices.filter((row) => row.net !== null);
  const missing = invoices.length - known.length;
  const event = new Map<string, number>();
  const addEvent = (date: string, amount: number) => { event.set(date, (event.get(date) ?? 0) + amount); };
  let salary = 0;
  let other = 0;
  for (const row of expenses) {
    if (["حقوق پرسنل", "هزینه — حقوق پرسنل", "payroll"].includes(row.kind)) salary += row.amount;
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

export async function financeFollowupReport(owner?: string, forToday = false, hideMoney = false) {
  const receivables = await listReceivables(false, owner);
  const rows = receivables.groups.flatMap(({ rows }) => rows);
  const ids = [...new Set(rows.flatMap((row) => row.due && row.orderId ? [row.orderId] : []))];
  const orders = await prisma.order.findMany({
    where: { id: { in: ids }, status: { not: "cancelled" } },
    select: { id: true, agreed: true, saleNumber: true, invoiceNumber: true, owner: { select: { id: true, name: true, displayName: true } },
      account: { select: { phones: { select: { number: true }, take: 1 }, contacts: { select: { name: true, phone: true } } } },
      financeFollowups: { orderBy: { at: "desc" }, select: { receivableId: true, result: true, promiseAt: true, nextAt: true } },
    },
  });
  const byId = new Map(orders.filter((row) => row.agreed).map((row) => [row.id, row]));
  const today = parseJalali(instantToJalaliIso(Date.now()))!;
  return rows.flatMap((row) => {
    const order = row.orderId ? byId.get(row.orderId) : undefined;
    const due = parseJalali(row.due);
    if (!order || !due || !row.due || !("amount" in row) || typeof row.amount !== "number") return [];
    const days = diffDays(due, today);
    if (forToday ? days !== 0 : days === 0 || days > 2) return [];
    const id = row.chequeId ?? order.id;
    return [{ id, orderId: order.id, account: row.accountName, due: row.due, days, amount: hideMoney ? undefined : row.amount,
      latest: order.financeFollowups.find((item) => item.receivableId === id),
      phone: order.account?.phones[0]?.number ?? order.account?.contacts.find(({ phone }) => phone)?.phone ?? "",
      contacts: order.account?.contacts.map(({ name }) => name) ?? [],
      reference: order.saleNumber ?? order.invoiceNumber ?? order.id, ownerId: order.owner?.id ?? "", owner: order.owner?.displayName ?? order.owner?.name ?? "—" }];
  }).sort((a, b) => a.due.localeCompare(b.due));
}
export type PanelProfit = Awaited<ReturnType<typeof profitReport>>;
export type PanelLeadRow = Awaited<ReturnType<typeof leadTeamReport>>[number];
export type PanelDueRow = Awaited<ReturnType<typeof financeFollowupReport>>[number];
