/**
 * OrderDetail — پرونده سفارش/پیش‌فاکتور، هم‌شکل با Demo (app/order.js).
 *
 * ساختار صفحه از Demo بازسازی شده است:
 *   - سربرگ `os-head` (شناسه، مشتری، چیپ وضعیت/مرحله، جعبه‌های جمع/دریافت/مانده، اقدام‌ها)
 *   - نوار مراحل `br-step os-steps` (order.js:60-66 — stepsHtml)
 *   - کادر «کار شما در این مرحله» (`.order-work`، معادل `frame()` در order.js:646-655)
 *   - بخش‌های اطلاعاتی `os-sec` (اقلام، خلاصه، مبالغ، دریافت‌ها، تاریخچه)
 *
 * نکته مهم: پنل اقدام مرحله **درون جریان صفحه** رندر می‌شود، نه به‌صورت
 * نوار شناور/مدال. هیچ دیالوگی خودکار باز نمی‌شود؛ دیالوگ‌ها فقط با
 * کلیک کاربر باز می‌شوند (مثل دکمه ویرایش).
 *
 * سرور منبع حقیقت است (R-02): دکمه‌ها بر اساس مجوز کلاینت پنهان
 * می‌شوند ولی هر مسیر API مجدداً مجوز را بررسی می‌کند. نسخه noMoney
 * با `"calc" in order` در زمان اجرا تشخیص داده می‌شود.
 *
 * تاریخ: ذخیره `YYYY/MM/DD` ASCII، نمایش فارسی (CD-06/CD-07)؛ مهرهای
 * زمانی UTC ms هستند.
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@components/ui";
import { Icon, type IconName } from "@components/ui/Icon";
import { EmptyState } from "@components/shared";
import { ErrorState, LoadingState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { toFaDigits, formatToman } from "@core/formatting";
import { formatJalaliFa, instantToJalali, parseJalali } from "@core/calendar";
import { faErrorMap } from "@core/validation";
import { ORDER_STATUS_LABELS, getStageByStep, ORDER_STAGES } from "../constants";
import { cancelOrderSchema } from "../schemas/order.schema";
import { canActOnStage, canCancelOrder } from "../lib/order-permissions";
import { isIncompleteCheque } from "../lib/cheque";
import { useOrderDetailQuery } from "../hooks/useOrders";
import {
  useCancelOrderMutation,
  usePrintTokenMutation,
} from "../hooks/useOrderMutations";
import type { OrderStageKey, StageOwnerRole } from "../constants/orderStage";
import type { OrderDetail as Order, OrderDetailNoMoney } from "../types/order.types";
import { OrderPipeline } from "./OrderPipeline";
import { StageActions } from "./StageActions";
import { PaymentPlanBuilder } from "./PaymentPlanBuilder";
import { PaymentsPanel } from "./PaymentsPanel";
import { ChequeEditor } from "./ChequeEditor";
import { OrderReceipts } from "./OrderReceipts";
import { OrderFormDialog } from "./OrderFormDialog";

export type OrderDetailProps = {
  financeReview?: boolean;
  id: string;
  backHref?: string;
};

/** برچسب نوع خط محصول (همان مقادیر leads LINE). */
const LINE_LABELS: Readonly<Record<"prod" | "agency", string>> = {
  prod: "محصولات تولیدی",
  agency: "محصولات نمایندگی",
};

/** برچسب نوع رخداد در تاریخچه مرحله. */
const LOG_KIND_LABELS: Readonly<Record<string, string>> = {
  stage: "انتقال مرحله",
  back: "بازگشت به مرحله قبل",
  skip: "پرش مراحل تولید",
  cancel: "لغو سفارش",
  done: "اتمام سفارش",
};

/** آیکن هر مرحله — Demo core.js:156-168. */
const STAGE_ICONS: Readonly<Record<OrderStageKey, IconName>> = {
  draft: "filePlus",
  smgr: "userSearch",
  mgr: "shield",
  send: "send",
  pay: "card",
  paccept: "calendar",
  make: "factory",
  qc: "checkCircle",
  daccept: "clipboard",
  prep: "box",
  deliver: "truck",
};

/** برچسب نقش مسئول مرحله (core.js:156-168). */
const WHO_LABELS: Readonly<Record<StageOwnerRole, string>> = {
  sales: "کارشناس فروش",
  salesManager: "مدیر فروش",
  management: "مدیر",
  finance: "مالی",
  production: "تولید",
  depot: "انبار",
};

/**
 * راهنمای گام‌های مرحله — عیناً Demo (app/order.js:634-645 `GUIDE`).
 * مراحل ۱ و ۴..۱۱ راهنما ندارند؛ برای ۱ فرم کامل خودش راهنماست.
 */
const STAGE_GUIDES: Readonly<Record<number, readonly string[]>> = {
  2: ["اقلام و مبلغ", "شرایط پرداخت", "نکته‌های سیستم", "تأیید یا برگشت"],
  3: ["اقلام و مبلغ", "شرایط پرداخت", "نکته‌های سیستم", "تأیید یا برگشت"],
  4: ["دیدن پیش‌فاکتور", "انتخاب راه ارسال", "«ارسال شد»"],
  5: ["شرایط قرار", "نحوه تأیید مشتری", "ثبت آنچه رسید", "قطعی کردن"],
  6: ["اقلام تولید", "کنترل مواد اولیه", "زمان‌بندی", "قبول"],
  7: ["اقلام تولید", "مواد اولیه", "شروع / پایان تولید"],
  8: ["سالم و ضایعات", "کنترل‌ها", "ارسال به دپو یا مشتری"],
  9: ["شمارش و تطبیق", "قبول"],
  10: ["اقلام", "چک‌لیست", "تعداد بسته", "«آماده شد»"],
  11: ["اقلام", "تحویل‌گیرنده", "«تحویل شد»"],
};

/** تاریخ خالص `YYYY/MM/DD` به نمایش فارسی — اگر نامعتبر بود خود رشته. */
function isoToFa(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = parseJalali(iso);
  return parsed ? formatJalaliFa(parsed) : toFaDigits(iso);
}

/** مهر زمانی UTC ms به نمایش فارسی. */
function atFa(at: number): string {
  return formatJalaliFa(instantToJalali(at));
}

/** برچسب نمایش انتقال مرحله — مثلاً «۲ → ۳» با برچسب مرحله. */
function stageMove(from: number | null, to: number): string {
  const toLabel = getStageByStep(to)?.label ?? `مرحله ${to}`;
  if (from === null) return toLabel;
  const fromLabel = getStageByStep(from)?.label ?? `مرحله ${from}`;
  return `${fromLabel} ← ${toLabel}`;
}

/** مهلت مرحله (میلی‌ثانیه) به متن کوتاه فارسی. */
function dueFa(dueMs: number): string {
  const hours = Math.round(dueMs / 3_600_000);
  return hours >= 24 ? `${toFaDigits(Math.round(hours / 24))} روز` : `${toFaDigits(hours)} ساعت`;
}

export function OrderDetail({ id, backHref = "/orders", financeReview }: OrderDetailProps) {
  const router = useRouter();
  const me = useMeQuery();
  const permissions = new Set(me.data?.permissions ?? []);
  const canEdit = permissions.has("orders.edit");
  const canChange = permissions.has("orders.status.change");
  const canSeeMoney = permissions.has("money.view");

  const query = useOrderDetailQuery(id);
  const cancel = useCancelOrderMutation();
  const printToken = usePrintTokenMutation();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Order | OrderDetailNoMoney | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const salesDraft = query.data?.stage === 1 && Boolean(me.data?.roles.includes("sales"));
  const draft = useOrderDetailQuery(editOpen && salesDraft ? id : null, "quote-draft");

  if (query.isLoading || me.isLoading) {
    return <LoadingState label="در حال بارگذاری سفارش…" />;
  }
  if (query.error) {
    return (
      <ErrorState
        title="بارگذاری سفارش ناموفق بود"
        message={query.error.message}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  const order = query.data;
  if (!order) {
    return (
      <EmptyState
        title="سفارش پیدا نشد"
        description="ممکن است سفارش حذف شده باشد یا شناسه نامعتبر باشد."
      />
    );
  }

  if (editOpen && salesDraft) {
    if (draft.isPending) return <LoadingState label="در حال بارگذاری پیش‌نویس…" />;
    if (draft.error) return <ErrorState message={draft.error.message} onRetry={() => void draft.refetch()} />;
    return <OrderFormDialog open inline quoteRole="sales" canEditUnitPrice order={draft.data ?? order} onClose={() => setEditOpen(false)} />;
  }

  const hasMoney = "calc" in order;
  const isOpen = order.status === "open";
  /** لغو فقط در stage ≤ ۵ (canCancel — order.js:59). */
  const canCancelHere = canChange && me.data && canCancelOrder(order, me.data.roles, me.data.id);
  /** ویرایش فقط در مرحله پیش از تولید. */
  const canEditHere = canEdit && isOpen && order.stage <= 5;

  const currentStage = getStageByStep(order.stage);
  const nextStage = ORDER_STAGES.find((s) => s.step === order.stage + 1);
  const guide = STAGE_GUIDES[order.stage] ?? [];
  const showsWorkspace = canChange && me.data && canActOnStage(order, me.data.roles, me.data.id);
  const showsAgreement = showsWorkspace && order.stage === 5;
  const chequeTask = backHref === "/orders?task=nochq" && order.stage >= 6;
  const canCompleteCheque = permissions.has("finance.edit") && Boolean(me.data?.roles.some((role) => role === "management" || role === "finance"));
  const confirmedStage = confirmation && getStageByStep(confirmation.stage);
  const incompleteCheques = confirmation?.cheques.filter(isIncompleteCheque).length ?? 0;
  const mayContinue = confirmation && me.data && canActOnStage(confirmation, me.data.roles, me.data.id);

  const handlePrint = (): void => {
    printToken.mutate(
      { id },
      {
        onSuccess: (data) => {
          void router.push(`/print/orders/${id}?t=${data.token}`);
        },
      },
    );
  };

  const handleCancel = (e: React.FormEvent): void => {
    e.preventDefault();
    setCancelError(null);
    const parsed = cancelOrderSchema.safeParse(
      { reason: cancelReason.trim() },
      { error: faErrorMap as never },
    );
    if (!parsed.success) {
      setCancelError(parsed.error.issues[0]?.message ?? "دلیل لغو را وارد کنید.");
      return;
    }
    cancel.mutate(
      { id: order.id, data: parsed.data },
      {
        onSuccess: () => {
          setCancelReason("");
        },
      },
    );
  };

  return (
    <div className="order-detail-shell flex flex-col gap-4">
      {/* سربرگ پرونده — Demo order.js:51-58 headHtml / br.css .os-head */}
      <header className="card os-head">
        <div className="os-title">
          <span className="os-file-icon" aria-hidden="true">
            <Icon name="file" />
          </span>
          <div className="os-title-main">
            <h1 className="os-h1">
              <span>{order.saleNumber ? "فاکتور" : "پیش‌فاکتور"} {toFaDigits(order.saleNumber ?? order.invoiceNumber ?? order.id)}</span>
              {order.accountName ? <span className="os-account"> — {order.accountName}</span> : null}
            </h1>
            <p className="os-meta">
              <span
                className="tag-chip"
                data-tone={order.status === "done" ? "success" : order.status === "cancelled" ? "danger" : "info"}
              >
                {ORDER_STATUS_LABELS[order.status]}
              </span>
              <span className="tag-chip" data-tone="warning">
                مرحله {toFaDigits(String(order.stage))} — {currentStage?.label ?? ""}
              </span>
              <span>{LINE_LABELS[order.line]}</span>
              {order.contactName ? <span>{order.contactName}</span> : null}
              <span>مسؤول: {order.ownerName ?? "—"}</span>
            </p>
          </div>
        </div>
        <div className="os-side">
          {hasMoney ? (
            <div className="os-sum">
              <div>
                <small>جمع کل</small>
                <b>
                  {formatToman(order.calc.total)} <em>تومان</em>
                </b>
              </div>
              {order.stage >= 5 || !isOpen ? (
                <div>
                  <small>دریافت‌شده</small>
                  <b>{formatToman(order.paid)}</b>
                </div>
              ) : null}
              {order.stage >= 5 || !isOpen ? (
                <div>
                  <small>مانده</small>
                  <b data-tone={order.balance > 0 ? "warning" : "success"}>
                    {formatToman(order.balance)}
                  </b>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="os-acts">
            <Button variant="ghost" size="sm" onClick={handlePrint} isLoading={printToken.isPending}>
              چاپ پیش‌فاکتور
            </Button>
            {canEditHere ? (
              <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}>
                ویرایش
              </Button>
            ) : null}
            <Link className="btn btn-ghost btn-sm" href={backHref}>
              بازگشت به لیست
            </Link>
          </div>
        </div>
      </header>

      {confirmation && confirmedStage ? <section className="done-card dc2 order-confirmation" role="status">
        <span className="dc-ic"><Icon name="checkCircle" /></span>
        <h2>انجام شد</h2>
        <p className="dc-msg">مشتری تأیید کرد و سفارش قطعی شد{incompleteCheques
          ? ` — ${toFaDigits(incompleteCheques)} چک ناقص (بعداً تکمیل)` : ""}
          {confirmation.stage === 9 ? " — از موجودی انبار دپو" : " — نیاز به تولید"}</p>
        <dl className="dc-sum">
          <div><dt>مرحله انجام‌شده</dt><dd>{getStageByStep(5)?.label}</dd></div>
          <div><dt>این سفارش الان</dt><dd>مرحله «{confirmedStage.label}» — {WHO_LABELS[confirmedStage.who]}</dd></div>
        </dl>
        <div className="dc-btns">
          {mayContinue && <button type="button" className="btn btn-primary btn-lg" data-cont onClick={() => setConfirmation(null)}>ادامه: {confirmedStage.label}</button>}
          <Link href="/" className="btn btn-lg">بازگشت به میز کار</Link>
        </div>
      </section> : <>
      {order.backNote ? (
        <div className="alert alert-warning os-backnote">
          <Icon name="alert" />
          <div>
            <h2 className="h3">یادداشت بازگشت</h2>
            <p className="timeline-note">{order.backNote.text}</p>
            <p className="field-hint">
              {order.backNote.by} — {atFa(order.backNote.t)}
            </p>
          </div>
        </div>
      ) : null}

      {/* نوار مراحل — Demo stepsHtml (order.js:60-66) */}
      <OrderPipeline
        stage={order.stage}
        stageKey={order.stageKey}
        status={order.status}
        skipped={order.skipped}
        times={order.times}
      />

      {/* کادر کار مرحله یا هشدار انتظار — Demo frame/waitBox (order.js:628-656) */}
      {showsWorkspace && currentStage ? (
        <section className="order-work" aria-label={`کار مرحله ${currentStage.label}`}>
          <header className="order-work-head">
            <span className="order-work-icon" aria-hidden="true">
              <Icon name={STAGE_ICONS[order.stageKey]} />
            </span>
            <div className="order-work-title">
              <small>کار شما در این مرحله</small>
              <h2>{currentStage.label}</h2>
              <p>{currentStage.action}</p>
            </div>
            <span className="order-work-due">
              <Icon name="clock" size="icon-sm" />
              {dueFa(order.stageDue)}
            </span>
          </header>
          {guide.length > 0 ? (
            <ol className="order-work-guide">
              {guide.map((text, i) => (
                <li key={text}>
                  <i>{toFaDigits(i + 1)}</i>
                  {text}
                </li>
              ))}
            </ol>
          ) : null}
          <div className="order-work-body">
            <StageActions order={order} financeReview={financeReview} onCustomerConfirmed={(updated) => {
              setConfirmation(updated);
              window.scrollTo(0, 0);
            }} />
          </div>
          {nextStage ? (
            <p className="order-work-next">
              <Icon name="left" size="icon-sm" />
              بعد از این، پرونده می‌رود به <b>{nextStage.label}</b> ({WHO_LABELS[nextStage.who]})
            </p>
          ) : null}
        </section>
      ) : isOpen && currentStage ? (
        <div className="alert alert-info os-wait">
          <Icon name="clock" />
          <span>
            <b>منتظر «{currentStage.label}»</b>
            <br />
            دست {WHO_LABELS[currentStage.who]} — {currentStage.action}
          </span>
        </div>
      ) : null}

      {order.status === "done" ? (
        <div className="alert alert-info os-wait">
          <Icon name="checkCircle" />
          <span>
            <b>سفارش تحویل شد و پرونده بسته است.</b>
            {hasMoney && order.balance > 0
              ? ` مانده حساب مشتری: ${formatToman(order.balance)} تومان (در دریافتنی‌ها)`
              : null}
          </span>
        </div>
      ) : null}
      {order.status === "cancelled" ? (
        <div className="alert alert-warning os-wait">
          <Icon name="x" />
          <span>
            <b>لغو شده</b>
            {order.cancelReason ?? ""}
          </span>
        </div>
      ) : null}

      {/* خلاصه سفارش */}
      <section className="card os-sec">
        <h2 className="h3">
          <Icon name="fileCheck" size="icon-sm" /> خلاصه سفارش
        </h2>
        <dl className="os-kv">
          <div>
            <dt>سررسید نهایی</dt>
            <dd>{isoToFa(order.dueDate) ?? "—"}</dd>
          </div>
          <div>
            <dt>تاریخ ثبت</dt>
            <dd>{atFa(order.createdAt)}</dd>
          </div>
          <div>
            <dt>اعتبار پیش‌فاکتور</dt>
            <dd>{toFaDigits(String(order.validDays))} روز</dd>
          </div>
          <div>
            <dt>تعداد اقلام</dt>
            <dd>{toFaDigits(String(order.itemCount))}</dd>
          </div>
          <div>
            <dt>پیش‌تنظیم پرداخت</dt>
            <dd>{order.preset.length > 0 ? order.preset : "—"}</dd>
          </div>
          <div>
            <dt>مالیات</dt>
            <dd>{order.noVat ? "بدون مالیات" : "مشمول مالیات"}</dd>
          </div>
        </dl>
        {order.note.length > 0 ? (
          <p className="os-note">
            <Icon name="edit" size="icon-sm" />
            {order.note}
          </p>
        ) : null}
      </section>

      {/* اقلام */}
      <section className="card os-sec">
        <h2 className="h3">
          <Icon name="box" size="icon-sm" /> اقلام سفارش
        </h2>
        <div className="tbl-wrap">
          <table className="tbl os-items">
            <caption className="sr-only">اقلام پیش‌فاکتور</caption>
            <thead>
              <tr>
                <th scope="col">ردیف</th>
                <th scope="col">محصول</th>
                <th scope="col">رنگ</th>
                <th scope="col">تعداد</th>
                {hasMoney ? <th scope="col">قیمت واحد</th> : null}
                {hasMoney ? <th scope="col">تخفیف قلم</th> : null}
                {hasMoney ? <th scope="col">مبلغ قلم</th> : null}
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, i) => (
                <tr key={item.id}>
                  <td>{toFaDigits(String(i + 1))}</td>
                  <td>
                    <div className="flex flex-col gap-1">
                      <b>{item.productName.length > 0 ? item.productName : item.productId}</b>
                      {item.productCode.length > 0 ? (
                        <span className="field-hint" dir="ltr">
                          {item.productCode} • {item.unit}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td>{item.color.length > 0 ? item.color : "—"}</td>
                  <td>
                    <span dir="ltr">
                      {toFaDigits(String(item.qty))} {item.unit}
                    </span>
                  </td>
                  {hasMoney && "price" in item ? (
                    <>
                      <td>
                        <span dir="ltr">{formatToman(item.price)} تومان</span>
                      </td>
                      <td>
                        <span dir="ltr">{toFaDigits(String(item.discount))}٪</span>
                      </td>
                      <td>
                        <span dir="ltr">
                          {formatToman(
                            Math.round(item.qty * item.price * (100 - item.discount)) / 100,
                          )}{" "}
                          تومان
                        </span>
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* مبالغ — Demo totalsHtml / br.css .os-tot */}
      {hasMoney ? (
        <section className="card os-sec">
          <h2 className="h3">
            <Icon name="coins" size="icon-sm" /> محاسبه مبالغ
          </h2>
          <dl className="os-tot">
            <SummaryRow label="جمع اقلام" value={order.calc.sub} />
            <SummaryRow
              label={`تخفیف کل (${toFaDigits(String(order.discPct))}٪)`}
              value={-order.calc.disc}
            />
            <SummaryRow label="هزینه‌های جانبی (حمل + نصب)" value={order.calc.extra} />
            <SummaryRow label="مبلغ خالص" value={order.calc.net} />
            <SummaryRow label="مالیات بر ارزش افزوده" value={order.calc.vat} muted={order.noVat} />
            <SummaryRow label="مبلغ نهایی" value={order.calc.total} strong />
            <SummaryRow label="پرداخت‌شده" value={order.paid} />
            <SummaryRow label="مانده" value={order.balance} strong />
          </dl>
          <p className="field-hint">
            مبالغ همیشه محاسبه می‌شوند و ذخیره نمی‌شوند (CD-29) — گردکردن مبالغ به
            نزدیک‌ترین ۱۰٬۰۰۰ تومان فقط در مولد برنامه پرداخت (R-08).
          </p>
        </section>
      ) : (
        <p className="text-muted">نقش شما مجوز مشاهده مبالغ این سفارش را ندارد (R-32).</p>
      )}

      {canSeeMoney && hasMoney && chequeTask && <OrderReceipts order={order} canComplete={canCompleteCheque} />}
      {canSeeMoney && hasMoney && !showsAgreement && !chequeTask ? (
        <>
          <PaymentPlanBuilder order={order} />
          <PaymentsPanel order={order} />
          <ChequeEditor order={order} />
        </>
      ) : null}

      {/* اطلاعات تولید — Demo infoSecs (order.js:603-604) */}
      {order.prod?.acceptedAt ? (
        <section className="card os-sec">
          <h2 className="h3">
            <Icon name="factory" size="icon-sm" /> تولید
          </h2>
          <dl className="os-kv">
            <div>
              <dt>زمان‌بندی</dt>
              <dd>
                {isoToFa(order.prod.start) ?? "—"} تا {isoToFa(order.prod.end) ?? "—"}
              </dd>
            </div>
            <div>
              <dt>شروع واقعی</dt>
              <dd>{order.prod.startedAt ? atFa(order.prod.startedAt) : "—"}</dd>
            </div>
            <div>
              <dt>کنترل کیفیت</dt>
              <dd>{order.prod.qc ? "ثبت شده" : "—"}</dd>
            </div>
          </dl>
          {order.prod.note.length > 0 ? (
            <p className="os-note">
              <Icon name="edit" size="icon-sm" />
              {order.prod.note}
            </p>
          ) : null}
        </section>
      ) : null}

      {order.prep ? (
        <section className="card os-sec">
          <h2 className="h3">
            <Icon name="box" size="icon-sm" /> آماده‌سازی بار
          </h2>
          <p>
            {toFaDigits(String(order.prep.packs))} بسته — {atFa(order.prep.t)}
          </p>
          {order.prep.note.length > 0 ? (
            <p className="os-note">
              <Icon name="edit" size="icon-sm" />
              {order.prep.note}
            </p>
          ) : null}
        </section>
      ) : null}

      {order.delivered ? (
        <section className="card os-sec">
          <h2 className="h3">
            <Icon name="truck" size="icon-sm" /> تحویل
          </h2>
          <p>
            تحویل به <b>{order.delivered.to}</b> در {atFa(order.delivered.t)}
          </p>
        </section>
      ) : null}

      <section className="card os-sec">
        <h2 className="h3">
          <Icon name="clock" size="icon-sm" /> تاریخچه مرحله
        </h2>
        {order.stageLog.length > 0 ? (
          <ul className="timeline">
            {[...order.stageLog]
              .sort((a, b) => b.at - a.at)
              .map((entry) => (
                <li className="timeline-item" key={entry.id}>
                  <div className="timeline-item-head">
                    <span className="tag-chip" data-tone="info">
                      {LOG_KIND_LABELS[entry.kind] ?? "تغییر مرحله"}
                    </span>
                    <span className="field-hint">
                      {entry.byName ?? "—"} — {atFa(entry.at)}
                    </span>
                  </div>
                  <p className="font-medium">{stageMove(entry.fromStage, entry.toStage)}</p>
                  {entry.note.length > 0 ? (
                    <p className="timeline-note">{entry.note}</p>
                  ) : null}
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-muted">هنوز رخدادی ثبت نشده است.</p>
        )}
      </section>

      {order.handoffs.length > 0 ? (
        <section className="card os-sec">
          <h2 className="h3">
            <Icon name="truck" size="icon-sm" /> سندهای تحویل (TR-)
          </h2>
          <ul className="timeline">
            {order.handoffs.map((handoff) => (
              <li className="timeline-item" key={handoff.id}>
                <div className="timeline-item-head">
                  <span className="field-hint">
                    {handoff.byName ?? "—"} — {atFa(handoff.at)}
                  </span>
                </div>
                <ul className="flex flex-col gap-1">
                  {handoff.lines.map((line, i) => (
                    <li key={`${handoff.id}-${i}`} dir="ltr">
                      {line.productId} • {toFaDigits(String(line.qty))}
                      {line.color.length > 0 ? ` • ${line.color}` : ""}
                    </li>
                  ))}
                </ul>
                {handoff.note.length > 0 ? (
                  <p className="timeline-note">{handoff.note}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canCancelHere ? (
        <section className="card os-sec">
          <form className="flex flex-col gap-3" onSubmit={handleCancel} noValidate>
            <div>
              <h2 className="h3">لغو سفارش</h2>
              <p className="field-hint">
                لغو فقط در مراحل قبل از تولید ممکن است (order.js:59) و نیاز به یادداشت
                دلیل دارد.
              </p>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="cancel-reason">
                دلیل لغو
              </label>
              <textarea
                id="cancel-reason"
                className="textarea"
                rows={2}
                maxLength={192}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={cancel.isPending}
              />
            </div>
            {cancelError ? (
              <p className="field-error" role="alert">
                {cancelError}
              </p>
            ) : null}
            {cancel.error ? (
              <p className="field-error" role="alert">
                {cancel.error.message}
              </p>
            ) : null}
            <div>
              <Button type="submit" variant="danger" isLoading={cancel.isPending}>
                لغو سفارش
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {editOpen && <OrderFormDialog open onClose={() => setEditOpen(false)} order={order}
              canRecordCosts={me.data?.roles.includes("management")}
              canEditUnitPrice={me.data?.roles.includes("sales")}
              quoteRole={me.data?.roles.includes("management") ? "management" : undefined} />}
      </>}
    </div>
  );
}

/** ردیف خلاصه مبالغ — همان ساختار `<dl class="os-tot">` Demo (بدون محاسبه‌ی جدید، CD-29). */
function SummaryRow({
  label,
  value,
  strong,
  muted,
}: {
  label: string;
  value: number;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div className={strong ? "os-tot-strong" : undefined}>
      <dt>{label}</dt>
      <dd>
        {muted ? (
          <span className="text-muted">مشمول نیست</span>
        ) : (
          <span dir="ltr">
            {formatToman(Math.abs(value))} تومان{value < 0 ? " (−)" : ""}
          </span>
        )}
      </dd>
    </div>
  );
}
