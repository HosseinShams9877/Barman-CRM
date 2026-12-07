/**
 * سرویس سفارش‌ها — منطق کسب‌وکار خط لوله ۱۱ مرحله‌ای (CD-04 گام ۴).
 *
 * قوانین کسب‌کار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - محاسبه مبالغ calc(o): sub → disc → extra → net → vat → total
 *    (app/core.js:231-240). مبالغ محاسبه می‌شوند، نه ذخیره‌شده (CD-29).
 *  - ماتریس مجوز جابه‌جایی مرحله can(o,r) — app/core.js:182-189:
 *      closed/cancelled → هیچ کاری نمی‌شود؛
 *      management → همه کارها؛
 *      مرحله ۵ (pay) → فقط finance؛
 *      مرحله با who = sales → خود مالک یا salesManager؛
 *      در غیر این صورت فقط نقش who.
 *  - لغو: stage ≤ ۵ توسط management/salesManager/salesِ مالک (canCancel —
 *    order.js:59) و با دلیل اجباری.
 *  - ارسال برای تأیید بر اساس نقش: sales → ۲، salesManager → ۳، بقیه → ۴
 *    (order.js:271-273).
 *  - بازگشت برای اصلاح: ۲/۳ → ۱ با یادداشت (data-rvgo back — order.js:698).
 *  - قطعی‌سازی (finalize — order.js:452-472): نحوه توافق اجباری
 *    (AGREED_HOW — order.js:391)؛ برنامه پرداخت باید با کل تسویه شود
 *    (|total − sum| < ۱ — order.js:147 ok4)؛ سفارش تولیدی → مرحله ۶،
 *    سفارش نمایندگی → پرش ۶/۷/۸ و مرحله ۹ (order.js:470-471).
 *  - پذیرش تولید: تاریخ پایان ≥ شروع (order.js:719).
 *  - کنترل کیفیت: تولید + ضایعات با دلیل، صدور سند تحویل TR-
 *    (qcok — order.js:728-747).
 *  - آماده‌سازی: همه چک‌لیست‌ها باید تیک بخورند (order.js:562).
 *  - تحویل: نام تحویل‌گیرنده اجباری، سفارش بسته می‌شود (order.js:573-576).
 *  - سقف تخفیف سه‌حالته CD-25 (order.js:143 + دستور مالک فاز ۴):
 *      cap = null → نامحدود؛ cap = 0 → بدون تخفیف؛ cap > 0 → سقف درصد.
 *      cap منفی نامعتبر است و در اعتبارسنجی رد می‌شود.
 *  - noMoney (R-32 / app/order.js:11): نقش‌های بدون money.view نسخه
 *    بدون فیلد پولی دریافت می‌کنند و ورودی‌های پولی تاریخچه فیلتر می‌شوند
 *    (MONEY_RE — order.js:606-607).
 *  - محدودیت PHASE_04 §۶: جمع payments + چک‌های تأییدشده نباید از کل
 *    تجاوز کند — در registerPayment / registerCheque بررسی می‌شود.
 */
import { z } from "zod";
import { DEPOT_FULFILLMENT_STAGES, ORDER_BUCKETS } from "../constants/buckets";
import { isIncompleteCheque } from "../lib/cheque";
import { canActOnStage, canCancelOrder, orderOwnerScope } from "../lib/order-permissions";
import { ROLE_TASKS, matchesTask } from "@modules/home/constants/tasks";
import { instantToJalaliIso, jalaliToInstant, parseJalali, startOfToday } from "@core/calendar";
import { depotInspection, draftQuotePlanSchema, quotePlanSchema, readAgreementReceipts } from "../schemas/order.schema";
import { prisma } from "@core/database/client";
import { nextPrefixedId, newMoveId } from "@core/database";
import { issueDocumentNumber } from "@modules/settings/services/document-numbering.service";
import { badRequest, conflict, forbidden, notFound } from "@core/errors";
import type { Role } from "@core/permissions";
import { getSettings, type DiscountCapMap } from "@modules/settings";
import { Prisma } from "@prisma/client";
import { invoiceProfit, recordedInvoiceProfit, type InvoiceProfit } from "../lib/invoiceProfit";
import { normalizeInvoiceSearch } from "../lib/invoiceDisplay";
import { agreementDifferences } from "../lib/customerAgreement";
import { agreementReceiptVersion, saveAgreementReceipts } from "./agreement.service";
import { readInvoicePlan, readIssuedInvoice, type IssuedInvoice } from "../schemas/issued-invoice.schema";
import { readSendChannels } from "./send-channels.service";
import { computeOnHand } from "@modules/inventory/services/stock.service";
import { computeReservedMap, freeQtyOfStock, reservedOf, addReservation, setOrderReservations, releaseReservations, reservationsOfOrder } from "@modules/inventory/services/reservation.service";
import { signedQty } from "@modules/inventory/lib/kinds";
import { round3 } from "@modules/production/services/bom.service";
import {
  getStage,
  ORDER_STAGES,
  ORDER_STATUS_LABELS,
  stageDueMs,
  stageWho,
  type OrderStageKey,
} from "../constants";
import type {
  OrderCalc,
  OrderDetail,
  OrderDetailNoMoney,
  OrderItemRow,
  OrderItemRowNoMoney,
  OrderListParams,
  OrderListResult,
  OrderListItem,
  OrderListItemNoMoney,
  PaymentRow,
  ChequeRow,
  StageLogRow,
  HandoffRow,
  PlanResult,
} from "../types/order.types";
import type {
  createOrderSchema,
  StageAction,
  updateOrderSchema,
} from "../schemas/order.schema";
import {
  generatePlan,
  generateQuotePlan,
  presetToParams,
  type PlanParams,
} from "./planGenerator";
import { PAYMENT_PRESETS } from "../constants";

type CreateInput = z.infer<typeof createOrderSchema>;
type UpdateInput = z.infer<typeof updateOrderSchema>;

/** هویت اجراکننده — از نشست ساخته می‌شود (CD-04 گام ۱/۲). */
export type Actor = {
  userId: string;
  roles: Role[];
  name?: string;
};

/**
 * محدوده دید لیست سفارش‌ها — مشابه سرنخ‌ها (leads ALLV — app/leads.js:15):
 * نقش sales فقط سفارش‌های خودش را می‌بیند (تعیین در Route Handler).
 */
export type OrderListScope = {
  role?: Role;
  restrictToOwner: boolean;
  userId: string;
};

// --- محاسبه مبالغ (calc(o) — core.js:231-240) -----------------------------

type ItemRow = { qty: number; price: number; discount: number };

/**
 * محاسبه مبالغ سفارش — پیاده‌سازی calc(o) در Demo (app/core.js:231-240).
 *
 *   sub   = Σ qty × price                        (با کسر تخفیف هر قلم)
 *   disc  = round(sub × discPct / 100) + discAmt
 *   extra = ship + install
 *   net   = sub − disc + extra
 *   vat   = noVat ? 0 : round(net × S.vat / 100)
 *   total = net + vat
 *
 * تخفیف هر قلم (PHASE_04 §۶) داخل sub اعمال می‌شود — انحراف کوچک از
 * Demo که تخفیف قلم نداشت (در گزارش فاز ۴ ثبت می‌شود).
 */
export function calcOrder(
  items: ItemRow[],
  opts: { discPct: number; discAmt: number; ship: number; install: number; noVat: boolean; vat: number },
): OrderCalc {
  const sub = items.reduce((acc, it) => acc + itemGross(it), 0);
  const disc = Math.round((sub * clamp0to100(opts.discPct)) / 100) + Math.max(0, opts.discAmt);
  const extra = Math.max(0, opts.ship) + Math.max(0, opts.install);
  const net = Math.max(0, sub - disc) + extra;
  const vat = opts.noVat ? 0 : Math.round((net * clamp0to100(opts.vat)) / 100);
  const total = net + vat;
  return { sub, disc, extra, net, vat, total };
}

/** ارزش ناخالص یک قلم — تخفیف قلم اعمال‌شده. */
function itemGross(it: ItemRow): number {
  const gross = it.qty * it.price;
  const d = clamp0to100(it.discount);
  return d > 0 ? Math.round(gross * (1 - d / 100)) : gross;
}

function orderDiscountPercent(items: ItemRow[], discPct: number, discAmt: number): number {
  if (discAmt === 0) return discPct;
  const subtotal = items.reduce((sum, item) => sum + itemGross(item), 0);
  if (subtotal <= 0) throw badRequest("ابتدا اقلام را کامل کنید.");
  return Math.max(discPct, Math.round((Math.round(subtotal * discPct / 100) + discAmt) / subtotal * 1000) / 10);
}

function clamp0to100(v: number): number {
  return Math.max(0, Math.min(100, v));
}

// --- سقف تخفیف سه‌حالته (CD-25 — order.js:143) ------------------------------

/**
 * سقف مؤثر تخفیف برای کاربر — بیشترین سقف بین نقش‌های او.
 * نقشی که در discountCap نباشد سقف ۰ دارد (order.js:143).
 * `null` یعنی نامحدود.
 */
export function effectiveDiscountCap(caps: DiscountCapMap | null, roles: Role[]): number | null {
  if (caps === null) return null; // کل ستون null → نامحدود (CD-25)
  let max: number | null = null;
  let seen = false;
  for (const role of roles) {
    const cap = caps[role];
    if (cap === undefined) continue;
    seen = true;
    if (cap === null) return null;
    max = max === null || cap > max ? cap : max;
  }
  return seen ? max : 0;
}

/**
 * اجرای سقف تخفیف در سرور — سه حالت CD-25.
 *
 * @throws badRequest اگر تخفیف از سقف بیشتر باشد یا سقف منفی باشد.
 */
export function assertDiscountCap(discPct: number, caps: DiscountCapMap | null, roles: Role[]): void {
  const cap = effectiveDiscountCap(caps, roles);
  if (cap !== null && cap < 0) {
    throw badRequest("تنظیمات سقف تخفیف نامعتبر است.");
  }
  if (cap === null) return; // نامحدود
  if (cap === 0 && discPct > 0) {
    throw badRequest("تخفیف مجاز نیست (سقف تخفیف صفر).");
  }
  if (discPct > cap) {
    throw badRequest("تخفیف از سقف مجاز بیشتر است.");
  }
}

export { canActOnStage } from "../lib/order-permissions";

// --- کمک‌ها ----------------------------------------------------------------

const MONEY_RE = /ریال|تومان|چک|واریز|پرداخت|پیش‌فاکتور|پیش فاکتور|تخفیف|قیمت|مبلغ/;

/** شماره مرحله → کلید مرحله. */
function stageKeyOf(step: number): OrderStageKey | null {
  const s = ORDER_STAGES.find((x) => x.step === step);
  return s ? s.key : null;
}

/** مرحله بعدی — null اگر آخرین مرحله باشد. */
function nextStep(step: number): number | null {
  const nxt = ORDER_STAGES.find((x) => x.step === step + 1);
  return nxt ? nxt.step : null;
}

function assertOpen(row: { status: string; id: string }): void {
  if (row.status === "cancelled") throw badRequest("سفارش لغو شده است.");
  if (row.status === "done") throw badRequest("سفارش بسته شده است.");
}

/**
 * رکورد لیست — فقط روابطی که آیتم لیست به آن نیاز دارد (حساب، مالک،
 * اقلام برای محاسبه، پرداخت/چک برای paid). تاریخچه و اسناد تحویل در لیست
 * بارگذاری نمی‌شوند (CD-09 — بار اضافی).
 */
type ListRow = Prisma.OrderGetPayload<{
  include: {
    account: { select: { name: true } };
    contact: { select: { name: true } };
    owner: { select: { name: true } };
    createdBy: { select: { name: true } };
    items: { include: { product: { select: { name: true; code: true; unit: true; line: true } } } };
    payments: { include: { by: { select: { name: true } } } };
    cheques: true;
  };
}>;

/**
 * رکورد جزئیات — مثل ListRow به‌علاوه تاریخچه مراحل و اسناد تحویل.
 *
 * نکته: `OrderHandoff` در schema رابطه‌ی `by User?` ندارد (تنها `byUserId`)،
 * بنابراین نام ثبت‌کننده با کوئری مجزا حل می‌شود (resolveHandoffNames).
 */
type OrderRow = Prisma.OrderGetPayload<{
  include: {
    account: { select: { name: true } };
    contact: { select: { name: true } };
    owner: { select: { name: true } };
    createdBy: { select: { name: true } };
    items: { include: { product: { select: { name: true; code: true; unit: true; line: true } } } };
    payments: { include: { by: { select: { name: true } } } };
    cheques: true;
    stageLog: { include: { by: { select: { name: true } } } };
    handoffs: true;
  };
}>;

export function invoiceDates(row: Pick<ListRow, "agreed" | "delivered" | "times" | "sent" | "createdAt">, version?: IssuedInvoice) {
  const times = asTimes(row.times);
  return {
    issuedAt: version?.issuedAt || times["2"] || times.smgr || asSent(row.sent)?.at || Number(row.createdAt),
    confirmedAt: asAgreed(row.agreed)?.t || undefined,
    deliveredAt: asDelivered(row.delivered)?.t || undefined,
  };
}

async function saveIssuedInvoice(tx: Prisma.TransactionClient, id: string, vatRate: number, actor: Actor, issuedAt?: number) {
  const order = await tx.order.findUnique({
    where: { id },
    include: {
      account: { select: { name: true, city: true,
        phones: { orderBy: { id: "asc" }, take: 1, select: { number: true } },
        contacts: { orderBy: { id: "asc" }, take: 1, select: { name: true, role: true, phone: true } },
      } },
      contact: { select: { name: true, role: true, phone: true } },
      owner: { select: { name: true } },
      createdBy: { select: { name: true } },
      items: { include: { product: { select: { name: true, code: true, unit: true, line: true } } } },
    },
  });
  if (!order) throw notFound("سفارش مورد نظر پیدا نشد.");
  const previous = readIssuedInvoice(order.issuedInvoice);
  const time = issuedAt ?? invoiceDates(order, previous).issuedAt;
  const calc = calcOrder(order.items, { ...order, vat: vatRate });
  const preset = PAYMENT_PRESETS.find((entry) => entry.key === order.preset);
  const params = preset ? presetToParams(preset) : asPlanBuilder(order.planBuilder);
  const manual = quotePlanSchema.safeParse(order.quotePlan);
  const plan = manual.success ? manual.data
    : params ? generateQuotePlan(params, calc.total, time).rows : readInvoicePlan(order.issuedInvoice) ?? [];
  const contact = order.contact ?? order.account?.contacts?.[0];
  const snapshot: IssuedInvoice = {
    issuedAt: time,
    issuedBy: (issuedAt ? actor.name : previous?.issuedBy) ?? order.createdBy?.name ?? order.owner?.name ?? null,
    accountName: order.account?.name ?? null,
    contactName: contact?.name ?? null,
    billing: { city: order.account?.city ?? "", phone: contact?.phone || order.account?.phones?.[0]?.number || "", role: contact?.role ?? "" },
    ownerName: order.owner?.name ?? null,
    calc, vatRate, plan,
    discPct: order.discPct, discAmt: order.discAmt, install: order.install, ship: order.ship,
    validDays: order.validDays, note: order.note, noVat: order.noVat,
    items: order.items.map(toItemRow),
  };
  await tx.order.update({
    where: { id },
    data: { issuedInvoice: snapshot, issuedProfit: invoiceProfit(calc.net, order) },
  });
}

/** تبدیل رکورد Prisma به آیتم لیست (نسخه کامل). */
function toListItem(row: ListRow, settings: { vat: number }, showProfit = false, version?: IssuedInvoice): OrderListItem {
  const calc = version?.calc ?? calcOrder(row.items, {
    discPct: row.discPct,
    discAmt: row.discAmt,
    ship: row.ship,
    install: row.install,
    noVat: row.noVat,
    vat: settings.vat,
  });
  const paid = paidOf(row);
  const key = stageKeyOf(row.stage);
  return {
    id: row.id,
    ...(row.invoiceNumber ? { invoiceNumber: row.invoiceNumber } : {}),
    ...(row.saleNumber ? { saleNumber: row.saleNumber } : {}),
    createdByName: version ? version.issuedBy : row.createdBy?.name,
    ...invoiceDates(row, version),
    hasRecordedPayments: row.payments.some((payment) => !payment.void && payment.amount > 0)
      || row.cheques.some((cheque) => cheque.amount > 0) || Boolean(readAgreementReceipts(row.agreed)?.creditReceipts.length),
    ...(showProfit ? { netProfit: recordedInvoiceProfit(row, calc.net).net } : {}),
    stage: row.stage,
    stageKey: key ?? "draft",
    status: row.status as OrderListItem["status"],
    line: row.line as "prod" | "agency",
    accountId: row.accountId,
    ...(row.backNote ? { returned: true } : {}),
    accountName: version ? version.accountName : row.account?.name ?? null,
    contactName: version ? version.contactName : row.contact?.name ?? null,
    leadId: row.leadId,
    ownerId: row.ownerId,
    ownerName: version ? version.ownerName : row.owner?.name ?? null,
    discPct: version?.discPct ?? row.discPct,
    calc,
    paid,
    balance: calc.total - paid,
    itemCount: version?.items.length ?? row.items.length,
    dueDate: Number(row.due) > 0 ? isoFromUtc(Number(row.due)) : null,
    stageAt: Number(row.stageAt),
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
}

/** جمع پرداخت‌های باطل‌نشده + چک‌های تأییدشده (paid — core.js:245-250). */
function paidOf(row: { payments: { void: boolean; amount: number }[]; cheques: { status: string; amount: number }[] }): number {
  const paySum = row.payments.filter((p) => !p.void).reduce((a, p) => a + p.amount, 0);
  const chqSum = row.cheques.filter((c) => c.status === "clear").reduce((a, c) => a + c.amount, 0);
  return paySum + chqSum;
}

/** تبدیل UTC ms به تاریخ خالص `YYYY/MM/DD` (CD-06) — بدون Intl. */
function isoFromUtc(ms: number): string | null {
  if (ms <= 0) return null;
  return instantToJalaliIso(ms);
}

/**
 * پیش‌نمایش پیش‌فاکتور (فاز ۱۰) — همان calc(o) و برنامه پرداخت، بدون ذخیره.
 * خروجی برای نمایش زنده در فرم ایجاد/ویرایش استفاده می‌شود.
 */
export async function previewOrder(
  input: CreateInput,
  roles?: Role[],
  quote = false,
): Promise<{ calc: OrderCalc; plan: PlanResult; discountCap?: number | null }> {
  const settings = await getSettings();
  const calc = calcOrder(input.items, {
    discPct: input.discPct,
    discAmt: input.discAmt,
    ship: input.ship,
    install: input.install,
    noVat: input.noVat,
    vat: settings.vat,
  });
  const preset = PAYMENT_PRESETS.find((p) => p.key === input.preset);
  let plan: PlanResult = { preset: "", rows: [], sum: 0 };
  if (input.quotePlan) {
    plan = { preset: "", rows: input.quotePlan, sum: input.quotePlan.reduce((sum, row) => sum + row.amount, 0) };
  } else {
    const builder = preset ? presetToParams(preset) : input.planBuilder;
    if (builder) plan = (quote ? generateQuotePlan : generatePlan)(builder, calc.total);
  }
  return { calc, plan, ...(roles ? { discountCap: effectiveDiscountCap(settings.discountCap, roles) } : {}) };
}

// --- لیست -------------------------------------------------------------------

export async function listOrders(
  params: OrderListParams,
  scope: OrderListScope,
  hideMoney: boolean,
): Promise<OrderListResult> {
  if (params.invoiceState) return listInvoices(params, params.invoiceState, scope, hideMoney);

  const lookup = params.id;
  const where: Prisma.OrderWhereInput = lookup ? { AND: [{ OR: [
    { id: lookup }, { invoiceNumber: lookup }, { saleNumber: lookup },
    ...(/^\d+$/.test(lookup) ? [{ id: "PF-" + lookup }] : []),
  ] }] } : {};
  if (params.stage !== null) where.stage = params.stage;
  if (params.status !== null) where.status = params.status;
  const bucket = ORDER_BUCKETS.find((b) => b.key === params.bucket);
  const bucketStages = params.bucket === "fulfillment" ? DEPOT_FULFILLMENT_STAGES : bucket?.stages;
  if (bucketStages) {
    const stages = params.stage === null ? bucketStages : bucketStages.filter((stage) => stage === params.stage);
    where.stage = { in: [...stages] };
    where.status = "open";
  }
  if (params.bucket === "mine" || params.incomplete || params.task) where.status = "open";
  if (params.overdue) where.due = { lt: BigInt(Date.now()) };
  if (scope.restrictToOwner) {
    where.ownerId = scope.userId;
  } else if (params.ownerId !== null) {
    where.ownerId = params.ownerId;
  }
  if (params.q.length > 0) {
    where.OR = [
      { id: { contains: params.q } },
      { invoiceNumber: { contains: params.q } },
      { saleNumber: { contains: params.q } },
      { account: { name: { contains: params.q } } },
      { account: { contacts: { some: { name: { contains: params.q } } } } },
    ];
  }

  // فیلتر «کارهای من» (?task=) — کلید یکی از TASKS نقش کاربر
  // (app/core.js:253-289). وظیفه پیدا نشد → نتیجه خالی.
  const taskDef =
    params.task && scope.role
      ? ROLE_TASKS[scope.role].find((t) => t.key === params.task) ?? null
      : null;
  if (params.task && !taskDef) {
    where.id = { in: [] };
  }
  if (params.incomplete || params.bucket === "mine" || taskDef) {
    const candidates = await prisma.order.findMany({ where, select: { id: true, stage: true, ownerId: true, due: true, cheques: true } });
    const tasks = scope.role ? ROLE_TASKS[scope.role].filter((t) => !t.info) : [];
    where.id = { in: candidates.filter((o) => {
      const incompleteCheques = o.cheques.filter(isIncompleteCheque).length;
      if (params.incomplete && !(o.stage >= 6 && incompleteCheques > 0)) return false;
      if (params.bucket === "mine" && !tasks.some((task) => matchesTask({ id: o.id, stage: o.stage, ownerId: o.ownerId, due: Number(o.due), customer: "", incompleteCheques }, task, scope.userId, Date.now()))) return false;
      return !taskDef || matchesTask({ id: o.id, stage: o.stage, ownerId: o.ownerId, due: Number(o.due), customer: "", incompleteCheques }, taskDef, scope.userId, Date.now());
    }).map((o) => o.id) };
  }

  const managementReview = scope.role === "management" && taskDef?.key === "approve";
  const salesReview = scope.role === "salesManager" && taskDef?.key === "review";
  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: managementReview || salesReview ? [{ stageAt: "desc" }, { id: "desc" }] : taskDef ? [{ due: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: {
        account: { select: { name: true, city: true } },
        contact: { select: { name: true } },
        owner: { select: { name: true } },
        createdBy: { select: { name: true } },
        items: { include: { product: { select: { name: true, code: true, unit: true, line: true } } } },
        payments: { include: { by: { select: { name: true } } } },
        cheques: true,
      },
    }),
  ]);

  const settings = await getSettings();
  // The Management queue shows who sent each invoice to stage 3.
  const reviewerIds = managementReview ? [...new Set(rows.flatMap((row) => asOk(row.smOk)?.by || []))] : [];
  const reviewers = reviewerIds.length ? await prisma.user.findMany({ where: { id: { in: reviewerIds } }, select: { id: true, name: true } }) : [];
  const names = new Map(reviewers.map((user) => [user.id, user.name]));
  const reviewAgents = salesReview ? await prisma.user.findMany({
    where: { roles: { some: { OR: [{ roleKey: "sales" }, { role: { base: "sales" } }] } } },
    select: { id: true, name: true, displayName: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  }) : [];
  const responsible = scope.role === "sales" && taskDef?.key === "wait" && rows.length
    ? await prisma.user.findFirst({
      where: { off: false, pending: false, roles: { some: { OR: [{ roleKey: "finance" }, { role: { base: "finance" } }] } } },
      select: { name: true, displayName: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }) : null;
  const items = rows.map((row) => {
    const item = toListItem(row, settings);
    if (params.stage === 6 || params.stage === 7 || scope.role === "production" && row.stage >= 7) {
      const schedule = asProd(row.prod);
      const deadline = isRecord(row.prod) ? row.prod.deliveryDue : undefined;
      const completion = isRecord(row.prod) ? row.prod.completedAt : undefined;
      const qc = isRecord(row.prod) && isRecord(row.prod.qc) ? row.prod.qc : undefined;
      const ordered = row.items.map(toItemRow);
      const scheduled = schedule?.lines ?? ordered.filter((_, index) => row.items[index]?.product?.line === "prod");
      item.productionQueue = {
        end: schedule?.end ?? "", startedAt: schedule?.startedAt ?? null, acceptedAt: schedule?.acceptedAt ?? null,
        deliveryDue: typeof deadline === "number" && Number.isFinite(deadline) ? deadline : null,
        completedAt: typeof completion === "number" ? completion : asTimes(row.times)[stageKeyOf(8) ?? "qc"] ?? null,
        grade: typeof qc?.grade === "number" ? qc.grade : null,
        items: scheduled.map(({ productId, qty, color }) => {
          const item = ordered.find((line) => line.productId === productId);
          return { productId, productName: item?.productName ?? productId, qty, color, unit: item?.unit ?? "" };
        }),
      };
    }
    if (managementReview) item.reviewSenderName = names.get(asOk(row.smOk)?.by ?? "") ?? row.createdBy?.name ?? row.owner?.name ?? "—";
    if (salesReview) item.reviewSenderName = row.owner?.name ?? "—";
    if (taskDef) item.taskDetails = {
      deadline: Number(row.due),
      ...(scope.role === "sales" && scope.restrictToOwner ? { total: item.calc.total } : {}),
      ...(row.account?.city ? { customerCity: row.account.city } : {}),
      ...(responsible ? { responsibleName: responsible.displayName ?? responsible.name } : {}),
      items: row.items.slice(0, 2).map(({ productId, product, qty }) => ({ name: product?.name ?? productId, qty })),
      incompleteCheques: row.cheques.filter(isIncompleteCheque).length,
      returnNote: asBackNote(row.backNote)?.text ?? null,
    };
    return stripListItem(item, hideMoney);
  });
  return { items, total, page: params.page, pageSize: params.pageSize,
    ...(salesReview ? { reviewAgents: reviewAgents.map(({ id, name, displayName }) => ({ id, name: displayName ?? name })) } : {}) };
}

/** invoices.js groups documents by agreement and delivery, independently of workflow stage. */
async function listInvoices(
  params: OrderListParams,
  state: NonNullable<OrderListParams["invoiceState"]>,
  scope: OrderListScope,
  hideMoney: boolean,
): Promise<OrderListResult> {
  const { pageSize } = params;
  if (state === "delivered" && scope.role !== "management") {
    return { items: [], invoiceStages: [], total: 0, page: 1, pageSize };
  }

  const ownerId = scope.restrictToOwner ? scope.userId : params.ownerId;
  const where: Prisma.OrderWhereInput = {
    status: { not: "cancelled" },
    ...(ownerId ? { ownerId } : {}),
    ...(params.id ? { OR: [{ id: params.id }, { invoiceNumber: params.id }, { saleNumber: params.id }] } : {}),
  };
  const candidates = await prisma.order.findMany({
    where,
    select: {
      id: true, invoiceNumber: true, saleNumber: true, stage: true, times: true, sent: true,
      agreed: true, delivered: true, createdAt: true, issuedInvoice: true, account: { select: { name: true } },
    },
  });
  const documents = candidates.flatMap((row) => {
    const version = readIssuedInvoice(row.issuedInvoice);
    const dates = invoiceDates(row, version);
    if (row.stage < 2 && !dates.confirmedAt) return [];
    const tab = scope.role === "management" && dates.deliveredAt
      ? "delivered" : dates.confirmedAt ? "confirmed" : "quote";
    return tab === state ? [{ ...row, ...dates, accountName: version ? version.accountName : row.account?.name }] : [];
  });
  const stages = new Map(documents.map((row) => [row.stage, Boolean(row.confirmedAt)]));
  const invoiceStages = [...stages].sort(([a], [b]) => a - b)
    .map(([stage, confirmed]) => ({ stage, confirmed }));
  const stage = params.stage !== null && stages.has(params.stage) ? params.stage : null;
  const search = normalizeInvoiceSearch(params.q);
  const sortKey = state === "delivered" ? "deliveredAt" : state === "confirmed" ? "confirmedAt" : "issuedAt";
  const matches = documents.filter((row) =>
    (stage === null || row.stage === stage) && (!search || [row.id, row.invoiceNumber, row.saleNumber, row.accountName]
      .some((value) => value && normalizeInvoiceSearch(value).includes(search))),
  ).sort((a, b) => (b[sortKey] ?? 0) - (a[sortKey] ?? 0) || b.id.localeCompare(a.id));
  const total = matches.length;
  const page = Math.min(params.page, Math.max(1, Math.ceil(total / pageSize)));
  const pageIds = matches.slice((page - 1) * pageSize, page * pageSize).map(({ id }) => id);
  if (!pageIds.length) return { items: [], invoiceStages, total, page, pageSize };

  const [settings, rows] = await Promise.all([
    getSettings(),
    prisma.order.findMany({
      where: { ...where, id: { in: pageIds } },
      include: {
        account: { select: { name: true } },
        contact: { select: { name: true } },
        owner: { select: { name: true } },
        createdBy: { select: { name: true } },
        items: { include: { product: { select: { name: true, code: true, unit: true, line: true } } } },
        payments: { include: { by: { select: { name: true } } } },
        cheques: true,
      },
    }),
  ]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const items = pageIds.flatMap((id) => {
    const row = byId.get(id);
    return row ? [stripListItem(toListItem(
      row, settings, !hideMoney && scope.role === "management", readIssuedInvoice(row.issuedInvoice),
    ), hideMoney)] : [];
  });
  return { items, invoiceStages, total, page, pageSize };
}

/** حذف فیلدهای پولی برای نقش‌های noMoney (R-32). */
function stripListItem(item: OrderListItem, hideMoney: boolean): OrderListItem | OrderListItemNoMoney {
  if (!hideMoney) return item;
  // تخریب واقعی نه فقط Type-cast — وگرنه فیلدها در JSON باقی می‌مانند (R-32).
  const { calc, paid, balance, discPct, netProfit, directExpenses, hasRecordedPayments, ...rest } = item;
  void hasRecordedPayments;
  void netProfit;
  void directExpenses;
  void calc;
  void paid;
  void balance;
  void discPct;
  return rest as OrderListItemNoMoney;
}

// --- جزئیات -----------------------------------------------------------------

export async function getOrder(
  id: string,
  hideMoney: boolean,
  allowCosts = false,
  ownerId?: string,
  invoice = false,
  draftOnly = false,
): Promise<OrderDetail | OrderDetailNoMoney> {
  const row = await prisma.order.findUnique({
    where: { id, ...(ownerId ? { ownerId } : {}) },
    include: {
      account: { select: { name: true, city: true,
        phones: { orderBy: { id: "asc" }, take: 1, select: { number: true } },
        contacts: { orderBy: { id: "asc" }, take: 1, select: { name: true, role: true, phone: true } },
      } },
      contact: { select: { name: true, role: true, phone: true } },
      owner: { select: { name: true } },
      createdBy: { select: { name: true } },
      items: { include: { product: { select: { name: true, code: true, unit: true, line: true } } } },
      payments: { include: { by: { select: { name: true } } } },
      cheques: true,
      stageLog: { orderBy: [{ at: "desc" }], include: { by: { select: { name: true } } } },
      handoffs: { orderBy: [{ at: "desc" }] },
    },
  });
  if (!row) throw notFound("سفارش مورد نظر پیدا نشد.");
  if (draftOnly && (row.stage !== 1 || row.status !== "open")) {
    throw notFound("این پیش‌نویس در دسترس نیست.");
  }
  if (invoice && (row.status === "cancelled" || (row.stage < 2 && !invoiceDates(row).confirmedAt))) {
    throw notFound("این پرونده در دسترس نیست.");
  }

  const settings = await getSettings();
  const handoffNames = await resolveHandoffNames(row.handoffs);
  const showCosts = allowCosts && !hideMoney;
  const issued = invoice || (row.stage === 5 && !hideMoney) ? readIssuedInvoice(row.issuedInvoice) : undefined;
  const version = invoice ? issued : undefined;
  const base = toListItem(row, settings, showCosts, version);
  const contact = row.contact ?? row.account?.contacts?.[0];
  const stageKey = stageKeyOf(row.stage) ?? "draft";
  // رزروهای فعال این سفارش — o.resv در Demo (app/order.js:557)
  const resv = await reservationsOfOrder(row.id);

  const detail: OrderDetail = {
    ...base,
    contactId: row.contactId,
    note: version?.note ?? row.note,
    validDays: version?.validDays ?? row.validDays,
    noVat: version?.noVat ?? row.noVat,
    ship: version?.ship ?? row.ship,
    install: version?.install ?? row.install,
    discAmt: version?.discAmt ?? row.discAmt,
    invoicePlan: version?.plan ?? readInvoicePlan(row.issuedInvoice),
    ...(!hideMoney ? { agreedCreditReceipts: readAgreementReceipts(row.agreed)?.creditReceipts } : {}),
    ...(row.stage === 5 && !hideMoney ? {
      agreementTotal: issued?.calc.total ?? base.calc.total, agreementPayee: settings.company.name,
      agreementReceiptVersion: agreementReceiptVersion(row.payments, row.cheques),
    } : {}),
    ...(invoice ? {
      issuedVatRate: version?.vatRate,
      contactName: version ? version.contactName : contact?.name ?? null,
      invoiceBilling: version?.billing ?? {
        city: row.account?.city ?? "", phone: contact?.phone || row.account?.phones?.[0]?.number || "", role: contact?.role ?? "",
      },
    } : {}),
    quotePlan: (row.stage === 1 ? draftQuotePlanSchema : quotePlanSchema).safeParse(row.quotePlan).data,
    preset: row.preset,
    paymentBank: row.paymentBank,
    paymentAccount: row.paymentAccount,
    planBuilder: asPlanBuilder(row.planBuilder),
    skipped: asNumberArray(row.skipped),
    backNote: asBackNote(row.backNote),
    smOk: asOk(row.smOk),
    mgrOk: asOk(row.mgrOk),
    times: asTimes(row.times),
    sent: asSent(row.sent),
    prod: asProd(row.prod),
    prep: asPrep(row.prep),
    delivered: asDelivered(row.delivered),
    agreed: asAgreed(row.agreed),
    cancelReason: row.cancelReason,
    resv,
    agencyShort: agencyShortOf(row, resv),
    ...(showCosts ? { directExpenses: (row.directExpenses ?? null) === null ? null : Number(row.directExpenses) } : {}),
    items: version?.items ?? row.items.map((item) => ({
      ...toItemRow(item),
      ...(showCosts ? { unitCost: (item.unitCost ?? null) === null ? null : Number(item.unitCost) } : {}),
    })),
    payments: row.payments.map(toPaymentRow),
    cheques: row.cheques.map(toChequeRow),
    stageLog: row.stageLog.map(toStageLogRow),
    handoffs: row.handoffs.map((h) => toHandoffRow(h, handoffNames.get(h.byUserId ?? "") ?? null)),
    stageWho: stageWho(stageKey),
    stageDue: stageDueMs(stageKey),
  };

  if (!hideMoney) return detail;
  return stripDetail(detail);
}

/** حذف فیلدهای پولی از جزئیات + اقلام + فیلتر ورودی‌های پولی تاریخچه. */
function stripDetail(detail: OrderDetail): OrderDetailNoMoney {
  const { calc, paid, balance, discPct, discAmt, ship, install, netProfit, directExpenses, hasRecordedPayments, invoicePlan, issuedVatRate, quotePlan, ...rest } = detail;
  void hasRecordedPayments;
  void invoicePlan;
  void issuedVatRate;
  void quotePlan;
  const items = detail.items.map((it) => {
    const { price, discount, unitCost, ...restItem } = it;
    return restItem as OrderItemRowNoMoney;
  });
  const payments = detail.payments.map(({ amount, ...payment }) => {
    void amount;
    return payment;
  });
  const cheques = detail.cheques.map(({ amount, ...cheque }) => {
    void amount;
    return cheque;
  });
  const stageLog = detail.stageLog.filter((l) => !MONEY_RE.test(l.note));
  return { ...rest, items, payments, cheques, stageLog };
}

function toItemRow(it: OrderRow["items"][number]): OrderItemRow {
  return {
    id: it.id,
    productId: it.productId,
    productName: it.product.name,
    productCode: it.product.code,
    unit: it.product.unit,
    qty: it.qty,
    price: it.price,
    discount: it.discount,
    color: it.color,
  };
}

/**
 * کسری کالای نمایندگی — معادل `o.agencyShort` در Demo (order.js:465):
 * اقلامی که رزرو نشده‌اند (resv < qty) و خط محصولشان `agency` است.
 * این مقدار در زمان قطعی‌سازی محاسبه و در هر خواندن بازنمایی می‌شود
 * (در Demo روی خود سفارش ذخیره می‌شد؛ اینجا از رزرو استنتاج می‌شود).
 */
function agencyShortOf(
  row: OrderRow,
  resv: Record<string, number>,
): { productId: string; qty: number }[] {
  return row.items
    .filter((it) => it.product.line === "agency")
    .map((it) => ({ it, gap: it.qty - (resv[it.productId] ?? 0) }))
    .filter((x) => x.gap > 0)
    .map((x) => ({ productId: x.it.productId, qty: round3(x.gap) }));
}

function toPaymentRow(p: OrderRow["payments"][number]): PaymentRow {
  return {
    id: p.id,
    ...(typeof p.planIndex === "number" ? { planIndex: p.planIndex } : {}),
    kind: p.kind as "cash" | "card",
    amount: p.amount,
    date: p.date,
    bank: p.bank,
    account: p.account,
    void: p.void,
    note: p.note,
    byName: p.by?.name ?? null,
    createdAt: Number(p.createdAt),
  };
}

function toChequeRow(c: OrderRow["cheques"][number]): ChequeRow {
  return {
    id: c.id,
    ...(typeof c.planIndex === "number" ? { planIndex: c.planIndex } : {}),
    sayad: c.sayad,
    amount: c.amount,
    due: c.due,
    status: c.status as ChequeRow["status"],
    ...(c.clearedAt ? { clearedAt: Number(c.clearedAt) } : {}),
    bank: c.bank,
    owner: c.owner,
    note: c.note,
    createdAt: Number(c.createdAt),
    updatedAt: Number(c.updatedAt),
  };
}

function toStageLogRow(l: OrderRow["stageLog"][number]): StageLogRow {
  return {
    id: l.id,
    fromStage: l.fromStage,
    toStage: l.toStage,
    at: Number(l.at),
    byName: l.by?.name ?? null,
    note: l.note,
    kind: l.kind,
  };
}

/**
 * حل نام ثبت‌کننده‌ی اسناد تحویل — `OrderHandoff` فقط `byUserId` دارد
 * (رابطه‌ی `by` در schema تعریف نشده)، بنابراین نام‌ها با یک کوئری
 * مجزای کاربر حل می‌شوند.
 */
async function resolveHandoffNames(
  handoffs: { byUserId: string | null }[],
): Promise<Map<string, string>> {
  const ids = [...new Set(handoffs.map((h) => h.byUserId).filter((x): x is string => x !== null))];
  if (ids.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(users.map((u) => [u.id, u.name]));
}

function toHandoffRow(h: OrderRow["handoffs"][number], byName: string | null): HandoffRow {
  return {
    id: h.id,
    lines: Array.isArray(h.lines) ? (h.lines as HandoffRow["lines"]) : [],
    at: Number(h.at),
    byName,
    note: h.note,
  };
}

// --- ایجاد / ویرایش -----------------------------------------------------------

/**
 * ایجاد پیش‌فاکتور — شناسه PF-<n> (X.nextId("PF") — core.js:364)، مرحله ۱.
 *
 * سقف تخفیف در زمان ایجاد با نقش ایجادکننده بررسی می‌شود (CD-25).
 *
 * `leadId` اگر داده شود: تبدیل سرنخ به پیش‌فاکتور (app/leads.js) —
 * سرنخ به مرحله "won" منتقل نمی‌شود چون معادل آن در این فاز تعریف نشده
 * (انحراف مستند شده در گزارش فاز ۴).
 */
export async function createOrder(input: CreateInput, actor: Actor, hideMoney = false): Promise<OrderDetail | OrderDetailNoMoney> {
  const settings = await getSettings();
  assertDiscountCap(orderDiscountPercent(input.items, input.discPct, input.discAmt), settings.discountCap, actor.roles);

  // «ثبت و ارسال برای تأیید» (فاز ۱۰) — مشتری در ارسال اجباری است.
  if (input.submit && !input.accountId) {
    throw badRequest("برای ارسال پیش‌فاکتور، مشتری را انتخاب کنید.");
  }
  if (input.submit && input.quotePlan) {
    assertQuotePlan(input.quotePlan, calcOrder(input.items, { ...input, vat: settings.vat }).total);
  }
  if (input.contactId && (!input.accountId || !await prisma.accountContact.findFirst({
    where: { id: input.contactId, accountId: input.accountId }, select: { id: true },
  }))) throw badRequest("مخاطب متعلق به مشتری انتخاب‌شده نیست.");
  if (input.leadId) await assertOrderLead(input.leadId, input.accountId, actor);
  const scopedOwner = orderOwnerScope(actor);
  if (scopedOwner && input.ownerId && input.ownerId !== scopedOwner) {
    throw forbidden("کارشناس فروش فقط می‌تواند برای خودش پیش‌فاکتور ثبت کند.");
  }

  const productIds = input.items.map((it) => it.productId);
  const products = await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true } });
  if (products.length !== new Set(productIds).size) {
    throw badRequest("یک یا چند محصول پیدا نشد.");
  }

  // شناسه‌های تمام سفارش‌ها (بدون فیلتر وضعیت) — شمارنده تک‌منهای Demo
  // (X.nextId در core.js:365 شمارنده را در meta.seq نگه می‌دارد و به وضعیت
  // سفارش وابسته نیست). فیلتر کردن فقط سفارش‌های open باعث می‌شد پس از
  // done/cancel شدن، شناسه تکراری تولید شود و کانسترینت یکتایی نقض گردد.
  const existing = await prisma.order.findMany({ select: { id: true } });
  const id = nextPrefixedId("PF", existing.map((o) => o.id));
  const now = Date.now();
  const stage1: OrderStageKey = "draft";
  const canRecordCosts = actor.roles.includes("management");
  if (!canRecordCosts && (input.directExpenses !== undefined || input.items.some((item) => item.unitCost !== undefined))) throw forbidden();

  await prisma.$transaction(async (tx) => {
    await tx.order.create({
      data: {
        id,
        ...(settings.invoiceNumbering ? { invoiceNumber: await issueDocumentNumber(tx, "PF", settings.invoiceNumbering) } : {}),
        accountId: input.accountId ?? null,
        contactId: input.contactId ?? null,
        leadId: input.leadId ?? null,
        line: input.line,
        stage: 1,
        status: "open",
        discPct: input.discPct,
        discAmt: input.discAmt,
        ship: input.ship,
        install: input.install,
        noVat: input.noVat,
        ...(typeof input.directExpenses === "number" ? { directExpenses: BigInt(input.directExpenses) } : {}),
        validDays: input.validDays,
        note: input.note,
        preset: input.preset,
        paymentBank: input.paymentBank ?? "",
        paymentAccount: input.paymentAccount ?? "",
        planBuilder: input.planBuilder as Prisma.InputJsonValue | undefined,
        quotePlan: input.quotePlan as Prisma.InputJsonValue | undefined,
        ownerId: input.ownerId ?? actor.userId,
        createdById: actor.userId,
        due: now + stageDueMs(stage1),
        stageAt: now,
        times: { draft: now },
        createdAt: now,
        updatedAt: now,
        items: {
          create: input.items.map((it) => ({
            productId: it.productId,
            qty: it.qty,
            price: it.price,
            discount: it.discount,
            color: it.color,
            ...(typeof it.unitCost === "number" ? { unitCost: BigInt(it.unitCost) } : {}),
          })),
        },
      },
    });
    await tx.orderStageLog.create({
      data: {
        orderId: id,
        fromStage: null,
        toStage: 1,
        at: now,
        byUserId: actor.userId,
        note: "ثبت پیش‌فاکتور",
        kind: "stage",
      },
    });

    // ارسال فوری پس از ایجاد — همان قانون نقش در doSubmit (order.js:271-273).
    if (input.submit) {
      const to = submissionStage(actor.roles);
      const toKey = stageKeyOf(to);
      await tx.order.update({
        where: { id },
        data: {
          stage: to,
          stageAt: now,
          due: now + (toKey ? stageDueMs(toKey) : 0),
          times: { draft: now, ...(toKey ? { [toKey]: now } : {}) },
          updatedAt: now,
        },
      });
      await saveIssuedInvoice(tx, id, settings.vat, actor, now);
      await tx.orderStageLog.create({
        data: {
          orderId: id,
          fromStage: 1,
          toStage: to,
          at: now,
          byUserId: actor.userId,
          note: "ثبت و ارسال برای تأیید",
          kind: "stage",
        },
      });
    }
  });

  return getOrder(id, hideMoney);
}

/**
 * ویرایش پیش‌فاکتور — فقط در مراحل قابل ویرایش (stage ≤ ۵ و open).
 * `undefined` یعنی «تغییر نده».
 */
export async function updateOrder(
  id: string,
  input: UpdateInput,
  actor: Actor,
  hideMoney: boolean,
): Promise<OrderDetail | OrderDetailNoMoney> {
  const ownerId = orderOwnerScope(actor);
  const row = await prisma.order.findUnique({ where: { id, ...(ownerId ? { ownerId } : {}) }, include: { items: true } });
  if (!row) throw notFound("سفارش مورد نظر پیدا نشد.");
  assertOpen(row);
  if ((input.quoteDraft || input.submit) && (row.stage !== 1 || input.reviewVersion === undefined)) {
    throw badRequest("پیش‌نویس را دوباره از میز کار باز کنید.");
  }
  if (input.submit && !canActOnStage(row, actor.roles, actor.userId)) {
    throw forbidden("در این مرحله اجازه انجام این کار را ندارید.");
  }
  if (row.stage > 5) {
    throw badRequest("در این مرحله ویرایش سفارش ممکن نیست.");
  }
  if (input.reviewVersion !== undefined && Number(row.updatedAt) !== input.reviewVersion) {
    throw conflict("پرونده تغییر کرده است؛ آخرین وضعیت را از میز کار باز کنید.");
  }
  const accountId = input.accountId === undefined ? row.accountId : input.accountId;
  if (input.leadId) await assertOrderLead(input.leadId, accountId, actor);
  if (input.contactId && (!accountId || !await prisma.accountContact.findFirst({
    where: { id: input.contactId, accountId }, select: { id: true },
  }))) throw badRequest("مخاطب متعلق به مشتری انتخاب‌شده نیست.");

  const settings = await getSettings();
  if (!actor.roles.includes("management") && (input.directExpenses !== undefined || input.items?.some((item) => item.unitCost !== undefined))) throw forbidden();
  const nextDiscPct = input.discPct ?? row.discPct;
  if (input.discPct !== undefined || input.discAmt !== undefined || input.items !== undefined) {
    assertDiscountCap(
      orderDiscountPercent(input.items ?? row.items, nextDiscPct, input.discAmt ?? row.discAmt),
      settings.discountCap,
      actor.roles,
    );
  }

  const data: Prisma.OrderUpdateInput = {};
  if (input.accountId !== undefined) data.account = input.accountId === null ? { disconnect: true } : { connect: { id: input.accountId } };
  if (input.contactId !== undefined) data.contact = input.contactId === null ? { disconnect: true } : { connect: { id: input.contactId } };
  else if (accountId !== row.accountId && row.contactId) data.contact = { disconnect: true };
  if (input.leadId) data.lead = { connect: { id: input.leadId } };
  else if (accountId !== row.accountId && row.leadId) data.lead = { disconnect: true };
  if (input.line !== undefined) data.line = input.line;
  if (input.discPct !== undefined) data.discPct = input.discPct;
  if (input.discAmt !== undefined) data.discAmt = input.discAmt;
  if (input.ship !== undefined) data.ship = input.ship;
  if (input.install !== undefined) data.install = input.install;
  if (input.noVat !== undefined) data.noVat = input.noVat;
  if (input.directExpenses !== undefined) data.directExpenses = input.directExpenses === null ? null : BigInt(input.directExpenses);
  if (input.validDays !== undefined) data.validDays = input.validDays;
  if (input.note !== undefined) data.note = input.note;
  if (input.preset !== undefined) data.preset = input.preset;
  if (input.planBuilder !== undefined) data.planBuilder = input.planBuilder ?? Prisma.DbNull;
  if (input.quotePlan !== undefined) data.quotePlan = input.quotePlan ?? Prisma.DbNull;
  else if (input.planBuilder !== undefined || (input.preset !== undefined && input.preset !== row.preset)) data.quotePlan = Prisma.DbNull;
  if (input.paymentBank !== undefined) data.paymentBank = input.paymentBank;
  if (input.paymentAccount !== undefined) data.paymentAccount = input.paymentAccount;
  data.updatedAt = input.reviewVersion === undefined ? Date.now() : Math.max(Date.now(), input.reviewVersion + 1);

  const nextPlan = input.quotePlan === undefined && data.quotePlan === undefined
    ? quotePlanSchema.safeParse(row.quotePlan).data : input.quotePlan;
  const submittedTo = input.submit ? submissionStage(actor.roles) : null;
  if (submittedTo || (row.stage > 1 && nextPlan)) {
    const items = input.items ?? row.items;
    const total = calcOrder(items, {
      discPct: nextDiscPct, discAmt: input.discAmt ?? row.discAmt, ship: input.ship ?? row.ship,
      install: input.install ?? row.install, noVat: input.noVat ?? row.noVat, vat: settings.vat,
    }).total;
    if (submittedTo) {
      if (!accountId) throw badRequest("برای ارسال پیش‌فاکتور، مشتری را انتخاب کنید.");
      if (!items.length || items.some((item) => !(item.qty > 0 && item.price > 0))) {
        throw badRequest("ابتدا اقلام پیش‌فاکتور را کامل کنید.");
      }
      const preset = PAYMENT_PRESETS.find((entry) => entry.key === (input.preset ?? row.preset));
      const builder = preset ? presetToParams(preset)
        : input.planBuilder === undefined ? asPlanBuilder(row.planBuilder) : input.planBuilder;
      const at = Number(data.updatedAt);
      assertQuotePlan(nextPlan ?? (builder ? generateQuotePlan(builder, total, at).rows : []), total);
      const stageKey = stageKeyOf(submittedTo);
      data.stage = submittedTo;
      data.stageAt = at;
      data.due = at + (stageKey ? stageDueMs(stageKey) : 0);
      data.times = { ...asTimes(row.times), ...(stageKey ? { [stageKey]: at } : {}) };
    } else if (nextPlan) {
      assertQuotePlan(nextPlan, total);
    }
  }

  if (input.items !== undefined) {
    const productIds = input.items.map((it) => it.productId);
    const products = await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true } });
    if (products.length !== new Set(productIds).size) {
      throw badRequest("یک یا چند محصول پیدا نشد.");
    }
    const oldItems = new Map(row.items.map((item) => [item.id, item]));
    const itemsChanged = input.items.length !== row.items.length || input.items.some((item) => {
      const old = item.id ? oldItems.get(item.id) : undefined;
      return old?.productId !== item.productId || old.qty !== item.qty;
    });
    if (itemsChanged || input.items.some((item) => typeof item.unitCost === "number")) data.costOfGoodsSold = null;
    data.items = {
      deleteMany: { orderId: id },
      create: input.items.map((it) => {
        const old = it.id ? oldItems.get(it.id) : undefined;
        return {
          productId: it.productId, qty: it.qty, price: it.price, discount: it.discount, color: it.color,
          unitCost: it.unitCost === undefined ? (old?.productId === it.productId ? old.unitCost : null)
            : it.unitCost === null ? null : BigInt(it.unitCost),
        };
      }),
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id, stage: row.stage, status: "open",
          ...(input.reviewVersion !== undefined ? { updatedAt: row.updatedAt } : {}) },
        data,
      });
      if (submittedTo) {
        const at = Number(data.updatedAt);
        await saveIssuedInvoice(tx, id, settings.vat, actor, at);
        await logEntry(tx, id, 1, submittedTo, actor, "ارسال برای تأیید", "stage", at);
      } else if (row.stage > 1) {
        await saveIssuedInvoice(tx, id, settings.vat, actor);
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw conflict("پرونده تغییر کرده است؛ آخرین وضعیت را از میز کار باز کنید.");
    }
    throw error;
  }
  return getOrder(id, hideMoney, actor.roles.includes("management"));
}

async function assertOrderLead(id: string, accountId: string | null | undefined, actor: Actor) {
  const ownerId = orderOwnerScope(actor);
  const lead = await prisma.lead.findFirst({ where: { id, ownerId }, select: { accountId: true } });
  if (!lead) throw notFound("سرنخ مورد نظر پیدا نشد.");
  if (accountId && lead.accountId !== accountId) throw badRequest("سرنخ متعلق به مشتری انتخاب‌شده نیست.");
}

// --- ماشین حالت مرحله -----------------------------------------------------------

/**
 * اجرای اقدام مرحله — معادل data-rvgo / modal actions در Demo.
 *
 * هر انتقال: مهر زمان مرحله (times[stageKey])، stageAt، due = الان + مهلت
 * مرحله جدید (setStage — core.js:171) و یک ورودی OrderStageLog.
 *
 * مجوزها: این تابع `canActOnStage` (core.js:182-189) را اجرا می‌کند —
 * Route Handler قبلاً مجوز `orders.status.change` را بررسی کرده است.
 */
export async function applyStageAction(
  id: string,
  action: StageAction,
  actor: Actor,
  hideMoney: boolean,
): Promise<OrderDetail | OrderDetailNoMoney> {
  const row = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!row) throw notFound("سفارش مورد نظر پیدا نشد.");
  assertOpen(row);

  if (!canActOnStage(row, actor.roles, actor.userId)) {
    throw forbidden("در این مرحله اجازه انجام این کار را ندارید.");
  }

  if ((action.action === "approve" || action.action === "return") && action.reviewVersion !== undefined) {
    if (!actor.roles.includes("management") && !actor.roles.includes("salesManager")) throw forbidden("فقط مدیر می‌تواند درباره این فاکتور تصمیم بگیرد.");
    const reviewStage = actor.roles.includes("management") ? 3 : 2;
    if (row.stage !== reviewStage || row.updatedAt !== BigInt(action.reviewVersion)) {
      throw conflict("وضعیت فاکتور تغییر کرده است. پرونده را دوباره باز کنید.");
    }
  }

  switch (action.action) {
    case "submit":
      return doSubmit(row, action, actor, hideMoney);
    case "approve":
      return doApprove(row, action, actor, hideMoney);
    case "return":
      return doReturn(row, action, actor, hideMoney);
    case "send":
      return doSend(row, action, actor, hideMoney);
    case "finalize":
      return doFinalize(row, action, actor, hideMoney);
    case "extendValidity":
    case "customerDeclined":
      return doAgreementDecision(row, action, actor, hideMoney);
    case "paccept":
      return doPaccept(row, action, actor, hideMoney);
    case "startProduction":
      return doStartProduction(row, actor, hideMoney, action.end);
    case "made":
      return doMade(row, action, actor, hideMoney);
    case "qc":
      return doQc(row, action, actor, hideMoney);
    case "receive":
      return doReceive(row, action, actor, hideMoney);
    case "daccept":
      return doDaccept(row, action, actor, hideMoney);
    case "prep":
      return doPrep(row, action, actor, hideMoney);
    case "depotInspect":
      return inspectDepot(row, action, actor, hideMoney);
    case "depotReturn":
      return returnDepot(row, action, actor, hideMoney);
    case "deliver":
      return doDeliver(row, action, actor, hideMoney);
  }
}

/** نوشتن ورودی تاریخچه مشترک. */
function logEntry(tx: Prisma.TransactionClient, orderId: string, from: number | null, to: number, actor: Actor, note: string, kind: string, now: number) {
  return tx.orderStageLog.create({
    data: { orderId, fromStage: from, toStage: to, at: now, byUserId: actor.userId, note, kind },
  });
}

/**
 * ارسال برای تأیید — نقش تعیین‌کننده مقصد (order.js:271-273):
 * sales → ۲، salesManager → ۳، بقیه → ۴.
 *
 * مشتری در زمان ارسال اجباری است (draftErrors — order.js:217-228).
 */
async function doSubmit(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "submit" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 1) throw badRequest("فقط پیش‌فاکتور در مرحله ثبت قابل ارسال است.");

  const accountId = action.accountId ?? row.accountId;
  if (!accountId) {
    throw badRequest("مشتری را انتخاب کنید.");
  }
  if (!row.items.length || row.items.some((item) => !(item.qty > 0 && item.price > 0))) {
    throw badRequest("ابتدا اقلام پیش‌فاکتور را کامل کنید.");
  }

  const to = submissionStage(actor.roles);

  const now = Date.now();
  const toKey = stageKeyOf(to);
  const fromKey = stageKeyOf(row.stage);
  const { vat } = await getSettings();
  const quotePlan = quotePlanSchema.safeParse(row.quotePlan);
  if (quotePlan.success) assertQuotePlan(quotePlan.data, calcOrder(row.items, { ...row, vat }).total);
  else if (row.quotePlan !== null && row.quotePlan !== undefined) throw badRequest("شرایط پرداخت را تعیین کنید.");
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id, stage: 1, status: "open" },
      data: {
        accountId,
        stage: to,
        stageAt: now,
        due: now + (toKey ? stageDueMs(toKey) : 0),
        times: { ...asTimes(row.times), ...(fromKey ? { [fromKey]: now } : {}), ...(toKey ? { [toKey]: now } : {}) },
        updatedAt: now,
      },
    });
    await saveIssuedInvoice(tx, row.id, vat, actor, now);
    await logEntry(tx, row.id, row.stage, to, actor, `ارسال برای تأیید${action.note ? " — " + action.note : ""}`, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

function submissionStage(roles: readonly Role[]) {
  return roles.includes("salesManager") ? 3 : roles.includes("sales") ? 2 : 4;
}

/** تأیید فروشکه/مدیر — ۲→۳ (smOk) یا ۳→۴ (mgrOk) — data-rvgo ok. */
async function doApprove(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "approve" }>, actor: Actor, hideMoney: boolean) {
  const to = nextStep(row.stage);
  if (to === null) throw badRequest("در آخرین مرحله امکان تأیید نیست.");
  if (row.stage === 1) throw badRequest("ابتدا پیش‌فاکتور را ارسال کنید.");
  if (row.stage >= 5) throw badRequest("در این مرحله تأیید معنا ندارد.");

  const now = Date.now();
  const toKey = stageKeyOf(to);
  const fromKey = stageKeyOf(row.stage);
  const review = action.reviewVersion !== undefined;
  let profit: InvoiceProfit | undefined;
  if (review) {
    const settings = await getSettings();
    const calc = calcOrder(row.items, { ...row, vat: settings.vat });
    const plan = resolvePlan(row, calc.total);
    if (!row.accountId || !row.items.length || row.items.some((item) => item.qty <= 0 || item.price <= 0)
      || calc.total <= 0 || !plan.rows.length || Math.abs(plan.sum - calc.total) >= 1) {
      throw badRequest("ابتدا اقلام، تخفیف و شرایط پرداخت را در فرم اصلاح بررسی کنید.");
    }
    assertDiscountCap(100 * calc.disc / calc.sub, settings.discountCap, [row.stage === 2 ? "salesManager" : "management"]);
    if (row.stage === 3 && !row.issuedProfit) profit = invoiceProfit(calc.net, row);
  }
  await prisma.$transaction(async (tx) => {
    await updateReviewDecision(tx, row, review, {
      stage: to,
      stageAt: now,
      due: now + (toKey ? stageDueMs(toKey) : 0),
      times: { ...asTimes(row.times), ...(fromKey ? { [fromKey]: now } : {}), ...(toKey ? { [toKey]: now } : {}) },
      updatedAt: now,
      ...(row.stage === 2 ? { smOk: { by: actor.userId, t: now } } : { mgrOk: { by: actor.userId, t: now } }),
      ...(review ? { backNote: Prisma.DbNull } : {}),
      ...(profit ? { issuedProfit: profit } : {}),
    });
    await logEntry(tx, row.id, row.stage, to, actor, `تأیید شد${action.note ? " — " + action.note : ""}`, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

/** بازگشت برای اصلاح — ۲/۳ → ۱ با یادداشت (data-rvgo back — order.js:698). */
async function doReturn(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "return" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 2 && row.stage !== 3) {
    throw badRequest("فقط مراحل تأیید قابل برگشت هستند.");
  }
  const now = Date.now();
  const text = [action.reason, action.note].filter((x) => x && x.length > 0).join(" — ");
  const review = action.reviewVersion !== undefined;
  const to = review && row.stage === 3 ? 2 : 1;
  const toKey = stageKeyOf(to) ?? "draft";
  await prisma.$transaction(async (tx) => {
    await updateReviewDecision(tx, row, review, {
      stage: to,
      stageAt: now,
      due: now + stageDueMs(toKey),
      times: { ...asTimes(row.times), [stageKeyOf(row.stage) ?? "draft"]: now, ...(review ? { [toKey]: now } : {}) },
      updatedAt: now,
      backNote: { by: actor.userId, t: now, text },
      smOk: row.stage === 2 || review || row.smOk === null ? Prisma.DbNull : row.smOk as Prisma.InputJsonValue,
      mgrOk: Prisma.DbNull,
    });
    await logEntry(tx, row.id, row.stage, to, actor, `برگشت برای اصلاح — ${text}`, "back", now);
  });
  return getOrder(row.id, hideMoney);
}

async function updateReviewDecision(tx: Prisma.TransactionClient, row: { id: string; stage: number; updatedAt: bigint }, review: boolean, data: Prisma.OrderUpdateManyMutationInput) {
  if (!review) {
    await tx.order.update({ where: { id: row.id }, data });
    return;
  }
  const { count } = await tx.order.updateMany({ where: { id: row.id, stage: row.stage, status: "open", updatedAt: row.updatedAt }, data });
  if (count !== 1) throw conflict("وضعیت فاکتور تغییر کرده است. پرونده را دوباره باز کنید.");
}

/** ارسال پیش‌فاکتور برای مشتری — ۴→۵ (data-sendnow — order.js:708). */
async function doSend(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "send" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 4) throw badRequest("ارسال فقط در مرحله «ارسال برای مشتری» ممکن است.");
  const now = Date.now();
  const channels = action.channels ? [...new Set(action.channels)] : undefined;
  if (channels) {
    const allowed = await readSendChannels();
    if (channels.some((channel) => !allowed.includes(channel))) throw badRequest("راه ارسال معتبر را انتخاب کنید.");
  }
  const via = (channels ?? action.via).join(channels ? "، " : "،");
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id, stage: 4, status: "open" },
      data: {
        stage: 5,
        stageAt: now,
        due: now + stageDueMs("pay"),
        times: { ...asTimes(row.times), send: now },
        sent: { via, at: now, ...(channels ? { channels } : {}) },
        updatedAt: now,
      },
    });
    if (row.leadId) await tx.leadFollowup.create({ data: {
      leadId: row.leadId, at: now, kind: "reminder", result: "", byUserId: actor.userId,
      nextAt: instantToJalaliIso(now + 86_400_000), nextAction: "پیگیری پیش‌فاکتور",
    } });
    await logEntry(tx, row.id, 4, 5, actor, `ارسال پیش‌فاکتور (${via})${action.note ? " — " + action.note : ""}`, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

const staleAgreement = () => conflict("وضعیت فاکتور تغییر کرده است. پرونده را دوباره باز کنید.");

async function doAgreementDecision(
  row: Prisma.OrderGetPayload<{ include: { items: true } }>,
  action: Extract<StageAction, { action: "extendValidity" | "customerDeclined" }>, actor: Actor, hideMoney: boolean,
) {
  if (row.stage !== 5 || Number(row.updatedAt) !== action.agreementVersion || asAgreed(row.agreed)?.t) throw staleAgreement();
  const now = Math.max(Date.now(), Number(row.updatedAt) + 1);
  await prisma.$transaction(async (tx) => {
    const where = { id: row.id, stage: 5, status: "open", updatedAt: row.updatedAt };
    if (action.action === "extendValidity") {
      await tx.order.update({ where, data: { validDays: (row.validDays || 3) + 3, updatedAt: now } });
      await logEntry(tx, row.id, 5, 5, actor, "اعتبار پیش‌فاکتور ۳ روز تمدید شد", "edit", now);
      return;
    }
    const reason = `مشتری نخرید — ${action.reason}${action.note ? ` (${action.note})` : ""}`;
    await tx.order.update({ where, data: { status: "cancelled", cancelReason: reason, updatedAt: now } });
    await releaseReservations(tx, row.id);
    await logEntry(tx, row.id, 5, 5, actor, `لغو شد: ${reason}`, "cancel", now);
    if (row.leadId) {
      await tx.lead.update({ where: { id: row.leadId }, data: {
        stage: "lost", lostReason: action.reason, lostFrom: "pf", updatedAt: now,
      } });
      await tx.leadFollowup.create({ data: { leadId: row.leadId, at: now, kind: "stage", result: "", note: reason, byUserId: actor.userId } });
    }
  }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw staleAgreement();
    throw error;
  });
  return getOrder(row.id, hideMoney);
}

/** Confirmation, cash and cheque records, and stock reservation commit together. */
async function doFinalize(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "finalize" }>, actor: Actor, hideMoney: boolean) {
  if ((action.agreementVersion !== undefined && (row.stage !== 5 || Number(row.updatedAt) !== action.agreementVersion))
    || asAgreed(row.agreed)?.t) throw staleAgreement();
  if (row.stage !== 5) throw badRequest("قطعی‌سازی فقط در مرحله پرداخت ممکن است.");
  if (actor.roles.includes("finance") && action.financeReview && !action.verified) {
    throw badRequest("تطبیق اطلاعات با دریافت‌های واقعی را تأیید کنید");
  }

  const settings = await getSettings();
  const issued = readIssuedInvoice(row.issuedInvoice);
  const calc = issued?.calc ?? calcOrder(row.items, {
    discPct: row.discPct,
    discAmt: row.discAmt,
    ship: row.ship,
    install: row.install,
    noVat: row.noVat,
    vat: settings.vat,
  });

  const issuedTerms = readInvoicePlan(row.issuedInvoice);
  const plan = issuedTerms?.length
    ? { rows: issuedTerms, sum: issuedTerms.reduce((sum, term) => sum + term.amount, 0) }
    : resolvePlan(row, calc.total);
  const receipts = action.receipts;
  if (receipts) {
    if (!action.receiptVersion) throw staleAgreement();
    const { remaining, differences } = agreementDifferences(plan.rows, receipts, calc.total);
    if (remaining) throw badRequest("تکلیف کل مبلغ معلوم نیست");
    if (differences.length && !action.changesAgreed) throw badRequest("تیک «تغییرات با مشتری توافق شد» را بزنید");
  } else if (!plan.rows.length) {
    throw badRequest("برنامه پرداخت مشخص نیست؛ ابتدا پیش‌تنظیم یا پارامترهای برنامه را تعیین کنید.");
  } else if (calc.total !== plan.sum) {
    throw badRequest("مجموع برنامه پرداخت با مبلغ کل برابر نیست.");
  }

  const now = Date.now();
  const howLabel = AGREED_HOW_LABEL(action.agreedHow);
  const planNote = plan.rows.map((r) => `${r.kind === "cheque" ? "چک" : r.kind === "cash" ? "نقد" : "اعتباری"} ${r.due ?? ""}`.trim()).join("، ");

  // رزرو موجودی انبار دپو — order.js:460-466:
  //   take = min(freeQty(pid, o.id), qty) — از موجودی آزاد (مجموع رزروهای
  //   سایر سفارش‌های باز کم شده — app/core.js:207-213). رزرو در همین
  //   تراکنش ثبت می‌شود تا سفارش و رزرو همگام بمانند.
  await prisma.$transaction(async (tx) => {
    const recorded = receipts && action.receiptVersion
      ? await saveAgreementReceipts(tx, row.id, plan.rows, receipts, actor.userId, now, row.paymentBank, row.paymentAccount, action.receiptVersion)
      : undefined;
    const [onHandMap, reservedMap, products] = await Promise.all([
      computeOnHand(tx),
      computeReservedMap(row.id, tx),
      tx.product.findMany({ where: { id: { in: row.items.map(({ productId }) => productId) } }, select: { id: true, line: true } }),
    ]);
    const byProduct = new Map(products.map(({ id, line }) => [id, line]));
    const reserve = new Map<string, number>();
    const production: HandoffRow["lines"] = [];
    for (const { productId, qty, color } of row.items) {
      const alreadyReserved = reserve.get(productId) ?? 0;
      const free = freeQtyOfStock(onHandMap[`depot|${productId}`] ?? 0, reservedOf(reservedMap, productId) + alreadyReserved);
      const take = round3(Math.min(qty, free));
      if (take > 0) reserve.set(productId, round3(alreadyReserved + take));
      const remaining = round3(qty - take);
      if (remaining > 0 && (byProduct.get(productId) ?? row.line) === "prod") {
        production.push({ productId, qty: remaining, color });
      }
    }
    const to = production.length ? 6 : 9;
    const toKey = stageKeyOf(to);
    await tx.order.update({
      where: { id: row.id, stage: 5, status: "open", updatedAt: row.updatedAt },
      data: {
        stage: to,
        stageAt: now,
        due: now + (toKey ? stageDueMs(toKey) : 0),
        times: { ...asTimes(row.times), pay: now, ...(toKey ? { [toKey]: now } : {}) },
        updatedAt: now,
        skipped: to === 6 ? [] : [6, 7, 8],
        ...(to === 6 ? { prod: { ...(isRecord(row.prod) ? row.prod : {}), lines: production } } : {}),
        agreed: { t: now, how: action.agreedHow, note: action.agreedNote,
          ...(recorded ? { by: actor.userId, diff: Boolean(action.changesAgreed), ...recorded } : {}) },
        ...(settings.invoiceNumbering && !row.saleNumber ? { saleNumber: await issueDocumentNumber(tx, "sale", settings.invoiceNumbering) } : {}),
      },
    });

    // ثبت رزروها — o.resv = resv (order.js:462)
    await setOrderReservations(tx, row.id, [...reserve].map(([productId, qty]) => ({ productId, qty })), now);
    if (receipts && !issued) await saveIssuedInvoice(tx, row.id, settings.vat, actor);

    // materialize: پرداخت‌ها و چک‌ها (rcInit — order.js:359-363).
    // جزئیات چک‌ها (فاز ۱۰) به ترتیب ردیف‌های چک اعمال می‌شود.
    const chequeDetails = action.cheques ?? [];
    let chequeIndex = 0;
    for (const [planIndex, r] of (receipts ? [] : plan.rows).entries()) {
      if (r.kind === "cash") {
        await tx.orderPayment.create({
          data: {
            orderId: row.id,
            planIndex,
            kind: "cash",
            amount: r.amount,
            date: instantToJalaliIso(now),
            bank: row.paymentBank,
            account: row.paymentAccount,
            note: "پیش‌پرداخت (قطعی‌سازی)",
            byUserId: actor.userId,
            createdAt: now,
          },
        });
      } else if (r.kind === "cheque") {
        const detail = chequeDetails[chequeIndex] ?? {};
        chequeIndex += 1;
        await tx.orderCheque.create({
          data: {
            orderId: row.id,
            planIndex,
            sayad: detail.sayad ?? "",
            amount: r.amount,
            due: detail.due ?? r.due ?? isoToday(),
            status: "hand",
            bank: detail.bank ?? "",
            owner: detail.owner ?? "",
            note: "چک برنامه پرداخت",
            createdAt: now,
            updatedAt: now,
          },
        });
      }
      // credit → فقط ثبت در تاریخچه (بعداً تسویه می‌شود).
    }

    if (to === 9) {
      await logEntry(tx, row.id, 5, 9, actor, "پرش مراحل تولید — از موجودی انبار دپو", "skip", now);
    }
    await logEntry(
      tx,
      row.id,
      5,
      to,
      actor,
      `قطعی شد — توافق: ${howLabel}${action.agreedNote ? " — " + action.agreedNote : ""} — برنامه: ${planNote}`,
      "stage",
      now,
    );
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2034")) {
      throw staleAgreement();
    }
    throw error;
  });

  return getOrder(row.id, hideMoney);
}

function assertQuotePlan(rows: PlanResult["rows"], total: number) {
  if (!rows.length || total <= 0) throw badRequest("شرایط پرداخت را تعیین کنید.");
  if (Math.abs(rows.reduce((sum, row) => sum + row.amount, 0) - total) >= 1) {
    throw badRequest("جمع ردیف‌های پرداخت با جمع کل برابر نیست.");
  }
}

/** برنامه پرداخت سفارش — شرایط ثبت‌شده در فاکتور یا سازندهٔ برنامه. */
function resolvePlan(row: Prisma.OrderGetPayload<{ include: { items: true } }>, total: number) {
  const rows = quotePlanSchema.safeParse(row.quotePlan).data ?? readInvoicePlan(row.issuedInvoice);
  if (rows?.length) return { preset: "", rows, sum: rows.reduce((sum, item) => sum + item.amount, 0) };
  const preset = PAYMENT_PRESETS.find((p) => p.key === row.preset);
  if (preset) {
    return generatePlan(presetToParams(preset), total);
  }
  const builder = asPlanBuilder(row.planBuilder);
  if (builder) {
    return generatePlan(builder, total);
  }
  return { preset: "", rows: [], sum: 0 };
}

/** پذیرش و زمان‌بندی تولید — ۶→۷ (paccept — order.js:719). */
async function doPaccept(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "paccept" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 6) {
    if (action.startNow) throw conflict("وضعیت سفارش تغییر کرده است. صف به‌روز شد.");
    throw badRequest("پذیرش فقط در مرحله «زمان‌بندی تولید» ممکن است.");
  }
  const now = Date.now();
  const start = action.startNow ? instantToJalaliIso(now) : action.start;
  if (action.end < start) throw badRequest("پایان باید برابر یا بعد از شروع باشد.");
  await prisma.$transaction(async (tx) => {
    const need = action.startNow ? await requiredProductionMaterials(row, tx) : null;
    await tx.order.update({
      where: { id: row.id, stage: 6, status: "open", ...(action.startNow ? { updatedAt: row.updatedAt } : {}) },
      data: {
        stage: 7,
        stageAt: now,
        due: now + stageDueMs("make"),
        times: { ...asTimes(row.times), paccept: now },
        updatedAt: now,
        prod: { ...(isRecord(row.prod) ? row.prod : {}), start, end: action.end, acceptedAt: now,
          startedAt: action.startNow ? now : null, note: action.note ?? "", qc: null, ...(need ? { used: need } : {}) },
      },
    });
    await logEntry(tx, row.id, 6, 7, actor, `زمان‌بندی تولید: ${start} تا ${action.end}`, "stage", now);
    if (need) await recordProductionMaterialUse(tx, row.id, need, actor, now);
  }, action.startNow ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } : undefined).catch((error: unknown) => {
    if (action.startNow && error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2034")) {
      throw conflict("وضعیت سفارش تغییر کرده است. صف به‌روز شد.");
    }
    throw error;
  });
  return getOrder(row.id, hideMoney);
}

/**
 * شروع تولید — ثبت startedAt بدون تغییر مرحله (pstart — order.js:722-726).
 *
 * متصل به حرکت‌های انبار (PHASE_05 §۸): `bomNeed(o.prod.lines)` محاسبه
 * می‌شود، در صورت کسری مواد مسدود می‌شود (order.js:509 — «شروع ممکن
 * نیست») و به‌ازای هر ماده حرکت `use` (منفی) در انبار raw با ref این
 * سفارش در همان تراکنش ثبت می‌شود. مقدار مصرف‌شده روی `prod.used`
 * ذخیره می‌شود (order.js:726).
 */
async function doStartProduction(row: Prisma.OrderGetPayload<{ include: { items: true } }>, actor: Actor, hideMoney: boolean, end?: string) {
  if (row.stage !== 7) throw badRequest("شروع تولید فقط در مرحله تولید ممکن است.");
  const prod = asProd(row.prod);
  if (prod?.startedAt) throw conflict("شروع تولید قبلاً ثبت شده است.");
  if (end && end < (prod?.start || isoToday())) throw badRequest("پایان باید برابر یا بعد از شروع باشد.");
  const need = await requiredProductionMaterials(row, prisma);
  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id, stage: 7, status: "open", updatedAt: row.updatedAt },
      data: {
        updatedAt: now,
        prod: { ...(isRecord(row.prod) ? row.prod : {}),
          ...(prod ?? { start: isoToday(), end: isoToday(), acceptedAt: null, note: "", qc: null }),
          ...(end ? { end } : {}), startedAt: now, used: need },
      },
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw conflict("وضعیت سفارش تغییر کرده است. صف به‌روز شد.");
      }
      throw error;
    });
    await recordProductionMaterialUse(tx, row.id, need, actor, now);
  });
  return getOrder(row.id, hideMoney);
}

async function requiredProductionMaterials(row: Prisma.OrderGetPayload<{ include: { items: true } }>, db: Prisma.TransactionClient) {
  // اقلام خط تولید این سفارش — معادل o.prod.lines در دمو (order.js:464).
  const items = asProd(row.prod)?.lines ?? row.items;
  const products = await db.product.findMany({
    where: { id: { in: items.map((it) => it.productId) } },
    select: { id: true, line: true, name: true },
  });
  const prodLineItems = items.filter((it) => products.find((p) => p.id === it.productId)?.line === "prod");
  if (prodLineItems.length === 0) {
    throw badRequest("این سفارش قلم تولیدی ندارد.");
  }

  // bomNeed(o.prod.lines) —order.js:723
  const need: Record<string, number> = {};
  for (const it of prodLineItems) {
    const bom = await db.bomItem.findMany({ where: { productId: it.productId } });
    for (const b of bom) {
      need[b.materialId] = (need[b.materialId] ?? 0) + b.qty * it.qty;
    }
  }

  // guard کسری — «شروع ممکن نیست» (order.js:509)
  const [onHandMap, materials] = await Promise.all([
    computeOnHand(db),
    db.material.findMany({ select: { id: true, name: true } }),
  ]);
  const nameById = new Map(materials.map((m) => [m.id, m.name]));
  const shortages: string[] = [];
  for (const [materialId, required] of Object.entries(need)) {
    const have = onHandMap[`raw|${materialId}`] ?? 0;
    if (have < required) shortages.push(nameById.get(materialId) ?? materialId);
  }
  if (shortages.length) {
    throw badRequest(`مواد اولیه کافی نیست: ${shortages.join("، ")}`);
  }
  return need;
}

async function recordProductionMaterialUse(tx: Prisma.TransactionClient, orderId: string, need: Record<string, number>, actor: Actor, now: number) {
  for (const [materialId, required] of Object.entries(need)) {
    await tx.move.create({
      data: { id: newMoveId(), wh: "raw", item: materialId, qty: signedQty("use", round3(required)), kind: "use", ref: orderId,
        at: BigInt(now), byUserId: actor.userId, note: `مصرف تولید ${orderId}` },
    });
  }
  await logEntry(tx, orderId, 7, 7, actor, "شروع تولید؛ مواد اولیه طبق فرمول کم شد", "stage", now);
}

/** پایان تولید — ۷→۸ (made — order.js:727). */
async function doMade(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "made" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 7) throw badRequest("پایان تولید فقط در مرحله تولید ممکن است.");
  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id },
      data: {
        stage: 8,
        stageAt: now,
        due: now + stageDueMs("qc"),
        times: { ...asTimes(row.times), make: now },
        updatedAt: now,
      },
    });
    await logEntry(tx, row.id, 7, 8, actor, `تولید شد${action.note ? " — " + action.note : ""}`, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

/**
 * کنترل کیفیت — ۸→۹ با تولید/ضایعات و صدور سند تحویل TR- (qcok —
 * order.js:728-747). سند شامل اقلام سفارش با مقدار سالم است.
 */
async function doQc(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "qc" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 8) throw badRequest("کنترل کیفیت فقط در مرحله خودش ممکن است.");
  const now = Date.now();
  const prod = asProd(row.prod);
  // شناسه سند تحویل — "TR-"+o.id.slice(3) در Demo (order.js:731).
  const handoffId = `TR-${row.id.slice(3)}`;

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id },
      data: {
        stage: 9,
        stageAt: now,
        due: now + stageDueMs("daccept"),
        times: { ...asTimes(row.times), qc: now },
        updatedAt: now,
        prod: {
          ...(isRecord(row.prod) ? row.prod : {}),
          ...(prod ?? { start: isoToday(), end: isoToday(), acceptedAt: null, startedAt: null, note: "", qc: null }),
          qc: { good: action.good, waste: action.waste, why: action.why },
        },
      },
    });
    await tx.orderHandoff.create({
      data: {
        id: handoffId,
        orderId: row.id,
        lines: (prod?.lines ?? row.items).map(({ productId, qty, color }) => ({ productId, qty, color })),
        at: now,
        byUserId: actor.userId,
        note: `سالم: ${action.good}${action.waste > 0 ? `، ضایعات: ${action.waste}` : ""}`,
      },
    });
    await logEntry(
      tx,
      row.id,
      8,
      9,
      actor,
      `کنترل کیفیت — سالم: ${action.good}${action.waste > 0 ? `، ضایعات: ${action.waste} (${action.why})` : ""} — سند ${handoffId}`,
      "stage",
      now,
    );
  });
  return getOrder(row.id, hideMoney);
}

/**
 * دریافت بار — ثبت در مرحله ۹ بدون تغییر مرحله (recv — order.js:748-757).
 *
 * متصل به سند تحویل TR- (PHASE_05 §۸): مقادیر رسید با سند مقایسه
 * می‌شود؛ مغایرت نیازمند یادداشت است (order.js:750). به‌ازای هر قلم با
 * مقدار مثبت حرکت `prod` (مثبت) در انبار depot ثبت می‌شود و رزرو
 * سفارش به همان مقدار اضافه می‌شود (order.js:752-753).
 */
async function doReceive(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "receive" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 9) throw badRequest("دریافت فقط در مرحله «قبول در انبار» ممکن است.");

  // سند تحویل این سفارش — "TR-"+o.id.slice(3) در دمو (order.js:731).
  const handoffId = `TR-${row.id.slice(3)}`;
  const handoff = await prisma.orderHandoff.findUnique({ where: { id: handoffId } });
  if (!handoff) throw badRequest("سند تحویل تولیدی برای این سفارش وجود ندارد.");

  // idempotency: ثبت دوگانه بار باعث شمارش مضاعف می‌شود (PHASE_05 §۸).
  const existing = await prisma.move.findFirst({ where: { kind: "prod", ref: row.id } });
  if (existing) {
    throw conflict("بار این سفارش قبلاً در انبار ثبت شده است.");
  }

  const docLines = asHandoffLines(handoff.lines);
  // مقادیر رسید — پیش‌فرض مقدار سند (order.js:749)
  const got = docLines.map((l) => {
    const entered = action.lines?.find((x) => x.productId === l.productId);
    return { productId: l.productId, qty: entered ? entered.qty : l.qty };
  });

  // مغایرت نیاز به توضیح دارد (order.js:750)
  const diffs: string[] = [];
  for (const l of got) {
    const doc = docLines.find((d) => d.productId === l.productId);
    if (doc && l.qty !== doc.qty) {
      diffs.push(`${l.productId}: سند ${doc.qty}، رسید ${l.qty}`);
    }
  }
  const note = action.note?.trim() ?? "";
  if (diffs.length > 0 && note.length === 0) {
    throw badRequest("مغایرت دارد؛ توضیح آن را بنویسید.");
  }

  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    // order.js:752-753 — حرکت‌های prod با مقدار رسید در دپو
    for (const l of got) {
      if (!(l.qty > 0)) continue;
      await tx.move.create({
        data: {
          id: newMoveId(),
          wh: "depot",
          item: l.productId,
          qty: signedQty("prod", round3(l.qty)),
          kind: "prod",
          ref: row.id,
          at: BigInt(now),
          byUserId: actor.userId,
          note: `ورود از تولید ${handoffId}`,
        },
      });
      // order.js:753 — رزرو سفارش به مقدار دریافتی اضافه می‌شود
      await addReservation(tx, row.id, l.productId, round3(l.qty), now);
    }
    await tx.order.update({ where: { id: row.id }, data: { updatedAt: now } });
    await logEntry(
      tx,
      row.id,
      9,
      9,
      actor,
      `انبار دپو سند ${handoffId} را تحویل گرفت` + (diffs.length ? ` — مغایرت: ${diffs.join("؛ ")} (${note})` : " — مطابق"),
      "stage",
      now,
    );
  });
  return getOrder(row.id, hideMoney);
}

/**
 * قبول در انبار دپو — ۹→۱۰ (daccept — order.js:748-761).
 *
 * ابتدا آمادگی بررسی می‌شود (readiness — order.js:536): اگر قلمی رزرو
 * کمتر از مقدار سفارش داشته باشد و موجودی آزاد نیز کافی نباشد، قبول
 * مسدود می‌شود (دکمه data-daccept در Demo با وجود کسری غیرفعال می‌شود —
 * order.js:548). در غیر این صورت رزرو تا مقدار کامل تکمیل می‌شود
 * (order.js:759).
 */
async function doDaccept(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "daccept" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 9) throw badRequest("قبول در انبار فقط در مرحله ۹ ممکن است.");

  // readiness — order.js:536: have = resv[pid]؛ اگر have < qty و
  // free + have < qty → کسری است و دکمه قبول غیرفعال می‌شود.
  const [onHandMap, reservedMap, ownResv] = await Promise.all([
    computeOnHand(),
    computeReservedMap(row.id),
    reservationsOfOrder(row.id),
  ]);
  const lack: string[] = [];
  for (const it of row.items) {
    const have = ownResv[it.productId] ?? 0;
    if (have < it.qty) {
      const free = freeQtyOfStock(
        onHandMap[`depot|${it.productId}`] ?? 0,
        reservedOf(reservedMap, it.productId),
      );
      if (free + have < it.qty) lack.push(`${it.productId} (${round3(it.qty - have - free)} کم)`);
    }
  }
  if (lack.length) {
    throw badRequest(`هنوز همه اقلام در انبار نیست — ${lack.join("، ")}`);
  }

  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id },
      data: {
        stage: 10,
        stageAt: now,
        due: now + stageDueMs("prep"),
        times: { ...asTimes(row.times), daccept: now },
        updatedAt: now,
      },
    });
    // order.js:759 — تکمیل رزرو اقلامی که هنوز کامل رزرو نشده‌اند
    for (const it of row.items) {
      const have = ownResv[it.productId] ?? 0;
      if (have < it.qty) {
        await addReservation(tx, row.id, it.productId, round3(it.qty - have), now);
      }
    }
    await logEntry(tx, row.id, 9, 10, actor, `قبول در انبار${action.note ? " — " + action.note : ""}`, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

/** آماده‌سازی بار — ۱۰→۱۱ (prep — order.js:762). */
async function assertDepotAllocation(tx: Prisma.TransactionClient, row: { id: string; items: { productId: string; qty: number }[] }) {
  const required = new Map<string, number>();
  for (const line of row.items) required.set(line.productId, round3((required.get(line.productId) ?? 0) + line.qty));
  const items = [...required.keys()];
  const [stock, orders, exits] = await Promise.all([
    tx.move.groupBy({ by: ["item"], where: { wh: "depot", item: { in: items } }, _sum: { qty: true } }),
    tx.reservation.groupBy({ by: ["productId"], where: { orderId: { not: row.id }, productId: { in: items } }, _sum: { qty: true } }),
    tx.stockExitLine.groupBy({ by: ["itemId"], where: { itemId: { in: items }, exit: { warehouse: "depot", status: "approved" } }, _sum: { qty: true } }),
  ]);
  for (const [id, qty] of required) {
    const available = round3((stock.find(({ item }) => item === id)?._sum.qty ?? 0)
      - (orders.find(({ productId }) => productId === id)?._sum.qty ?? 0)
      - (exits.find(({ itemId }) => itemId === id)?._sum.qty ?? 0));
    if (available < qty) throw conflict("موجودی قابل تخصیص تغییر کرده است.");
  }
}

async function inspectDepot(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "depotInspect" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 10 || !actor.roles.includes("depot")) throw forbidden("این سفارش در صف آماده‌سازی دپو نیست.");
  const lines = new Map(action.lines.map((line) => [line.id, line]));
  if (action.lines.length !== row.items.length || lines.size !== row.items.length || row.items.some(({ id }) => !lines.has(id))) {
    throw conflict("وضعیت یا اقلام سفارش تغییر کرده است.");
  }
  const discrepancies = row.items.filter((item) => {
    const line = lines.get(item.id)!;
    return round3(line.qty) !== round3(item.qty) || !line.matched;
  });
  if (discrepancies.some(({ id }) => !lines.get(id)?.reason)) throw badRequest("دلیل مغایرت را وارد کنید.");
  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    if (!discrepancies.length) await assertDepotAllocation(tx, row);
    await tx.order.update({
      where: { id: row.id, stage: 10, status: "open", updatedAt: row.updatedAt },
      data: discrepancies.length ? { prep: { inspection: action.lines }, updatedAt: now } : {
        stage: 11, stageAt: now, due: now + stageDueMs("deliver"), times: { ...asTimes(row.times), prep: now },
        updatedAt: now, prep: { t: now, by: actor.userId },
      },
    });
    await logEntry(tx, row.id, 10, discrepancies.length ? 10 : 11, actor,
      discrepancies.length ? "مغایرت آماده‌سازی ثبت شد" : "آماده تحویل به مشتری", "stage", now);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return getOrder(row.id, hideMoney);
}

async function returnDepot(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "depotReturn" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 11 || !actor.roles.includes("depot")) throw forbidden("سفارش آماده تحویل نیست.");
  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    await tx.order.update({ where: { id: row.id, stage: 11, status: "open", updatedAt: row.updatedAt }, data: {
      stage: 10, stageAt: now, updatedAt: now, due: now + stageDueMs("prep"), prep: Prisma.DbNull,
    } });
    await logEntry(tx, row.id, 11, 10, actor, "بازگشت به آماده‌سازی · " + action.note, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

export async function readDepotQueue() {
  const rows = await prisma.order.findMany({
    where: { OR: [{ stage: { in: [10, 11] }, status: "open" }, { status: "done", delivered: { not: Prisma.DbNull } }] },
    select: { id: true, saleNumber: true, invoiceNumber: true, stage: true, stageAt: true, times: true, prep: true, delivered: true,
      account: { select: { name: true } }, items: { orderBy: { id: "asc" }, select: {
        id: true, qty: true, color: true, product: { select: { name: true, unit: true } },
      } } },
  });
  return rows.map((row) => {
    const prep = isRecord(row.prep) ? row.prep : {};
    const check = depotInspection.safeParse(prep.inspection);
    const receipt = asDelivered(row.delivered);
    const delivered = isRecord(row.delivered) ? row.delivered : {};
    return { id: row.id, reference: row.saleNumber ?? row.invoiceNumber ?? row.id, customer: row.account?.name ?? "—",
      stage: row.stage, at: Number(row.stageAt), queuedAt: asTimes(row.times).daccept ?? Number(row.stageAt),
      inspection: check.success ? check.data : [], readyAt: typeof prep.t === "number" ? prep.t : Number(row.stageAt),
      lines: row.items.map((line) => ({ id: line.id, qty: line.qty, color: line.color, ...line.product })),
      receipt: receipt?.t ? { ...receipt, note: typeof delivered.note === "string" ? delivered.note : "" } : null };
  });
}
export type DepotQueueRow = Awaited<ReturnType<typeof readDepotQueue>>[number];

async function doPrep(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "prep" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 10) throw badRequest("آماده‌سازی فقط در مرحله خودش ممکن است.");
  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id },
      data: {
        stage: 11,
        stageAt: now,
        due: now + stageDueMs("deliver"),
        times: { ...asTimes(row.times), prep: now },
        updatedAt: now,
        prep: { t: now, packs: action.packs, checks: action.checks, note: action.note ?? "" },
      },
    });
    await logEntry(tx, row.id, 10, 11, actor, `آماده شد — ${action.packs} بسته`, "stage", now);
  });
  return getOrder(row.id, hideMoney);
}

/**
 * تحویل به مشتری — ۱۱ → done (deliverAll — order.js:573-576).
 *
 * متصل به حرکت‌های انبار (PHASE_05 §۸): به‌ازای هر قلم سفارش حرکت
 * `sale` (منفی) در انبار depot با ref این سفارش ثبت می‌شود —
 * «اقلام خودکار از موجودی انبار دپو کم می‌شود» (order.js:573-576).
 */
async function doDeliver(row: Prisma.OrderGetPayload<{ include: { items: true } }>, action: Extract<StageAction, { action: "deliver" }>, actor: Actor, hideMoney: boolean) {
  if (row.stage !== 11) throw badRequest("تحویل فقط در مرحله آخر ممکن است.");
  const now = Date.now();
  const date = parseJalali(action.date);
  if (action.date && action.date > instantToJalaliIso(now)) throw badRequest("تاریخ تحویل معتبر وارد کنید.");
  const deliveredAt = date ? jalaliToInstant(date) : now;
  await prisma.$transaction(async (tx) => {
    if (action.date) await assertDepotAllocation(tx, row);
    await tx.order.update({
      where: { id: row.id, stage: 11, status: "open" },
      data: {
        stageAt: now,
        times: { ...asTimes(row.times), deliver: deliveredAt },
        updatedAt: now,
        status: "done",
        delivered: { t: deliveredAt, to: action.to, ...(action.note ? { note: action.note } : {}) },
      },
    });
    // order.js:573 — حرکت‌های sale به‌ازای هر قلم سفارش
    for (const it of row.items) {
      await tx.move.create({
        data: {
          id: newMoveId(),
          wh: "depot",
          item: it.productId,
          qty: signedQty("sale", round3(it.qty)),
          kind: "sale",
          ref: row.id,
          at: BigInt(deliveredAt),
          byUserId: actor.userId,
          note: "تحویل به مشتری",
        },
      });
    }
    // order.js:575 — o.resv = {}؛ بار تحویل شد و رزرو آزاد می‌شود.
    await releaseReservations(tx, row.id);
    await logEntry(tx, row.id, 11, 11, actor, `تحویل به ${action.to}${action.note ? " — " + action.note : ""}`, "done", now);
  });
  return getOrder(row.id, hideMoney);
}

/**
 * لغو سفارش — فقط stage ≤ ۵ توسط management/salesManager/sales مالک
 * (canCancel — order.js:59) و با دلیل اجباری. رزروهای فعال (در صورت
 * وجود) آزاد می‌شوند (order.js:458 در Demo سفارش cancelled را از جمع
 * رزروها خارج می‌کند — core.js:209).
 */
export async function cancelOrder(
  id: string,
  reason: string,
  actor: Actor,
  hideMoney: boolean,
): Promise<OrderDetail | OrderDetailNoMoney> {
  const row = await prisma.order.findUnique({ where: { id } });
  if (!row) throw notFound("سفارش مورد نظر پیدا نشد.");
  assertOpen(row);

  if (!canCancelOrder(row, actor.roles, actor.userId)) {
    throw forbidden("لغو این سفارش مجاز نیست.");
  }

  const now = Date.now();
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: row.id },
      data: { status: "cancelled", cancelReason: reason, updatedAt: now },
    });
    // آزادسازی رزرو — سفارش لغو‌شده دیگر موجودی را قفل نمی‌کند.
    await releaseReservations(tx, row.id);
    await logEntry(tx, row.id, row.stage, row.stage, actor, `لغو سفارش — ${reason}`, "cancel", now);
  });
  return getOrder(id, hideMoney);
}

// --- تبدیل‌های امن Json → نوع ----------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asNumberArray(v: unknown): number[] {
  return Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : [];
}

function asBackNote(v: unknown): { by: string; t: number; text: string } | null {
  if (!isRecord(v)) return null;
  return {
    by: typeof v["by"] === "string" ? v["by"] : "",
    t: typeof v["t"] === "number" ? v["t"] : 0,
    text: typeof v["text"] === "string" ? v["text"] : "",
  };
}

function asOk(v: unknown): { by: string; t: number } | null {
  if (!isRecord(v)) return null;
  return {
    by: typeof v["by"] === "string" ? v["by"] : "",
    t: typeof v["t"] === "number" ? v["t"] : 0,
  };
}

function asTimes(v: unknown): Record<string, number> {
  if (!isRecord(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === "number") out[k] = val;
  }
  return out;
}

function asSent(v: unknown): { via: string; at: number } | null {
  if (!isRecord(v)) return null;
  return {
    via: typeof v["via"] === "string" ? v["via"] : "",
    at: typeof v["at"] === "number" ? v["at"] : 0,
  };
}

/** خطوط سند تحویل — `lines` JSON روی OrderHandoff (order.js:731). */
function asHandoffLines(v: unknown): { productId: string; qty: number; color: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    .map((x) => ({
      productId: typeof x["productId"] === "string" ? x["productId"] : "",
      qty: typeof x["qty"] === "number" ? x["qty"] : 0,
      color: typeof x["color"] === "string" ? x["color"] : "",
    }))
    .filter((x) => x.productId.length > 0);
}

function asProd(v: unknown): NonNullable<OrderDetail["prod"]> | null {
  if (!isRecord(v)) return null;
  return {
    ...(Array.isArray(v["lines"]) ? { lines: asHandoffLines(v["lines"]) } : {}),
    start: typeof v["start"] === "string" ? v["start"] : "",
    end: typeof v["end"] === "string" ? v["end"] : "",
    acceptedAt: typeof v["acceptedAt"] === "number" ? v["acceptedAt"] : null,
    startedAt: typeof v["startedAt"] === "number" ? v["startedAt"] : null,
    note: typeof v["note"] === "string" ? v["note"] : "",
    qc: isRecord(v["qc"])
      ? {
          good: typeof v["qc"]["good"] === "number" ? v["qc"]["good"] : 0,
          waste: typeof v["qc"]["waste"] === "number" ? v["qc"]["waste"] : 0,
          why: typeof v["qc"]["why"] === "string" ? v["qc"]["why"] : "",
        }
      : null,
    used: isRecord(v["used"])
      ? Object.entries(v["used"]).reduce<Record<string, number>>((acc, [k, val]) => {
          if (typeof val === "number") acc[k] = val;
          return acc;
        }, {})
      : null,
  };
}

function asPrep(v: unknown): NonNullable<OrderDetail["prep"]> | null {
  if (!isRecord(v)) return null;
  return {
    t: typeof v["t"] === "number" ? v["t"] : 0,
    packs: typeof v["packs"] === "number" ? v["packs"] : 0,
    checks: Array.isArray(v["checks"]) ? v["checks"].filter((x): x is string => typeof x === "string") : [],
    note: typeof v["note"] === "string" ? v["note"] : "",
  };
}

function asDelivered(v: unknown): NonNullable<OrderDetail["delivered"]> | null {
  if (!isRecord(v)) return null;
  return {
    t: typeof v["t"] === "number" ? v["t"] : 0,
    to: typeof v["to"] === "string" ? v["to"] : "",
  };
}

function asAgreed(v: unknown): NonNullable<OrderDetail["agreed"]> | null {
  if (!isRecord(v)) return null;
  return {
    t: typeof v["t"] === "number" ? v["t"] : 0,
    how: typeof v["how"] === "string" ? v["how"] : "",
    note: typeof v["note"] === "string" ? v["note"] : "",
  };
}

function asPlanBuilder(v: unknown): PlanParams | null {
  if (!isRecord(v)) return null;
  const rest = v["rest"];
  if (rest !== "cash" && rest !== "cheque" && rest !== "credit") return null;
  const gap = v["gap"];
  const first = v["first"];
  return {
    pre: typeof v["pre"] === "number" ? v["pre"] : 0,
    preMode: v["preMode"] === "amt" ? "amt" : "pct",
    preAmt: typeof v["preAmt"] === "number" ? v["preAmt"] : 0,
    rest,
    n: typeof v["n"] === "number" ? v["n"] : 1,
    gap: gap === "15d" || gap === "1m" || gap === "2m" || gap === "3m" ? gap : "1m",
    first: first === "15d" || first === "1m" || first === "2m" || first === "3m" ? first : "1m",
  };
}

// --- کمک‌های نمایش -----------------------------------------------------------

function AGREED_HOW_LABEL(key: string): string {
  const map: Record<string, string> = { call: "تلفنی", pay: "واریز", chq: "چک", visit: "حضوری" };
  return map[key] ?? key;
}

function isoToday(): string {
  return instantToJalaliIso(startOfToday());
}

/** برچسب فارسی وضعیت سفارش (Q-11). */
export function statusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS] ?? status;
}

/** برچسب فارسی مرحله. */
export function stageLabel(step: number): string {
  const key = stageKeyOf(step);
  return key ? getStage(key).label : `مرحله ${step}`;
}
