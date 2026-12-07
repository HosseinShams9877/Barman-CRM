/**
 * StageActions — اقدامات هر مرحله‌ی خط لوله (PHASE_04 §۱۰).
 *
 * هر اقدام فقط در مرحله‌ای که سرور آن را می‌پذیرد ارائه می‌شود (ماشین
 * حالت order.service.ts:618 `applyStageAction` — منبع حقیقت):
 *   submit  فقط stage 1 (accountId اجباری — doSubmit)
 *   approve stage 2 (smOk) یا 3 (mgrOk)
 *   return  فقط stage 2/3 → 1 با backNote
 *   send    فقط stage 4 → 5 با via
 *   finalize فقط stage 5 → 6 یا ۹ با agreedHow
 *   paccept فقط stage 6 با start/end جلالی
 *   startProduction/made فقط stage 7
 *   qc      فقط stage 8 (why وقتی waste>0 اجباری)
 *   receive/daccept فقط stage 9
 *   prep    فقط stage 10 (همه‌ی چک‌لیست تیک‌اجباری)
 *   deliver فقط stage 11 با تحویل‌گیرنده
 *
 * پنهان‌سازی دکمه بر اساس مجوز کلاینت است (R-02) — سرور منبع حقیقت
 * است و هر اقدام غیرمجاز با ۴۰۳ رد می‌شود. اعتبارسنجی کلاینت همان
 * اسکیمای سرور است (R-13) با نقشه‌ی خطای فارسی (CD-28).
 */
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Input } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import { JalaliDateInput } from "@components/shared";
import { apiFetch } from "@core/api";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { faErrorMap } from "@core/validation";
import { formatPhoneFa, formatToman, toEnDigits, toFaDigits } from "@core/formatting";
import { useAccountQuery } from "@modules/customers/hooks/useAccount";
import { useStockQuery } from "@modules/inventory/hooks/useMoves";
import { useAccountsQuery } from "@modules/customers/hooks/useAccounts";
import {
  BACK_REASONS,
  PREP_CHECKS,
  QC_CHECKS,
} from "../constants";
import type { SendVia } from "../constants";
import { stageActionSchema, type StageAction } from "../schemas/order.schema";
import { usePrintTokenMutation, useStageActionMutation } from "../hooks/useOrderMutations";
import { useOrderDetailQuery } from "../hooks/useOrders";
import { invoiceAmount } from "../lib/invoiceDisplay";
import { CustomerAgreement } from "./CustomerAgreement";
import "@/styles/globalCss/send-order.css";
import { useToast } from "@components/feedback";
import { PAYMENT_KIND_LABELS, PAYMENT_PRESETS, getStageByStep, presetLabel } from "../constants";
import { generatePlan, presetToParams, type PlanParams } from "../services/planGenerator";
import type { OrderDetail, OrderDetailNoMoney } from "../types/order.types";

/** کلیدهای چک‌لیست کیفیت/آماده‌سازی — همان ماشین مقداری Demo (order.js). */
type QcCheckKey = (typeof QC_CHECKS)[number];
type PrepCheckKey = (typeof PREP_CHECKS)[number];

export type StageActionsProps = {
  order: OrderDetail | OrderDetailNoMoney;
  financeReview?: boolean;
  onCustomerConfirmed?: (order: OrderDetail | OrderDetailNoMoney) => void;
};

/**
 * پنل اقدامات مرحله‌ی فعلی — در وضعیت باز و با مجوز تغییر وضعیت
 * نمایش داده می‌شود. سایر حالت‌ها فقط یک توضیح می‌دهند.
 */
export function StageActions({ order, financeReview, onCustomerConfirmed }: StageActionsProps) {
  const me = useMeQuery();
  const permissions = new Set(me.data?.permissions ?? []);
  const canChange = permissions.has("orders.status.change");

  if (order.status === "done") {
    return (
      <section className="card os-sec">
        <p className="text-muted">این سفارش تسویه و بسته شده است؛ اقدامی ممکن نیست.</p>
      </section>
    );
  }
  if (order.status === "cancelled") {
    return (
      <section className="card os-sec">
        <p className="text-muted">این سفارش لغو شده است؛ اقدامی ممکن نیست.</p>
      </section>
    );
  }
  if (!canChange) {
    return (
      <section className="card os-sec">
        <p className="text-muted">شما مجوز تغییر مرحله‌ی این سفارش را ندارید.</p>
      </section>
    );
  }

  switch (order.stage) {
    case 1:
      return <SubmitPanel order={order} />;
    case 2:
    case 3:
      return <ReviewBar order={order} />;
    case 4:
      return <SendPanel order={order} />;
    case 5:
      return "calc" in order ? <CustomerAgreement order={order} terms={planOf(order)?.rows ?? []}
        requiresVerification={financeReview && me.data?.roles.includes("finance")} onConfirmed={onCustomerConfirmed} /> : null;
    case 6:
      return <PacceptPanel order={order} />;
    case 7:
      return <ProductionPanel order={order} />;
    case 8:
      return <QcPanel order={order} />;
    case 9:
      return (
        <div className="flex flex-col gap-4">
          <ReceivePanel order={order} />
          <DacceptPanel order={order} />
        </div>
      );
    case 10:
      return <PrepPanel order={order} />;
    case 11:
      return <DeliverPanel order={order} />;
    default:
      return null;
  }
}

// --- زیرساختر مشترک -----------------------------------------------------

type PanelProps = {
  order: OrderDetail | OrderDetailNoMoney;
};

/** رابط مشترک همه‌ی پنل‌ها: ارسال اقدام + خطای سرور + خطای هر فیلد. */
function useStageAction(orderId: string) {
  const action = useStageActionMutation();
  const toast = useToast();
  const run = (payload: StageAction): void => {
    action.mutate(
      { id: orderId, data: payload },
      {
        onSuccess: (updated) => {
          // بازخورد پیشرفت مرحله (فاز ۱۰) — مرحله بعدی به‌وضوح اعلام می‌شود.
          const label =
            updated.status === "done"
              ? "تحویل شد"
              : updated.status === "cancelled"
                ? "لغو شد"
                : (getStageByStep(updated.stage)?.label ?? `مرحله ${updated.stage}`);
          toast.push(`مرحله بعدی: ${label}`, "success");
        },
      },
    );
  };
  return { run, pending: action.isPending, error: action.error?.message ?? null };
}

/** برنامه پرداخت پیشنهادی سفارش — برای نمایش در تأیید مدیریت (فاز ۱۰). */
function planOf(order: OrderDetail | OrderDetailNoMoney) {
  if (!("calc" in order)) return null;
  const rows = order.invoicePlan?.length ? order.invoicePlan : order.quotePlan;
  if (rows?.length) {
    return { label: presetLabel(order.preset) || "برنامه دلخواه", preset: order.preset, rows, sum: rows.reduce((sum, row) => sum + row.amount, 0) };
  }
  if (order.preset) {
    const preset = PAYMENT_PRESETS.find((p) => p.key === order.preset);
    if (preset) return { label: presetLabel(preset.key), ...generatePlan(presetToParams(preset), order.calc.total) };
  }
  if (order.planBuilder) {
    return { label: "برنامه دلخواه", ...generatePlan(order.planBuilder as PlanParams, order.calc.total) };
  }
  return null;
}

/**
 * خلاصه شرایط پرداخت پیشنهادی — شرایطی که کارشناس/مدیر فروش تعیین کرده
 * و مدیریت باید تأیید کند (فاز ۱۰).
 */
function PaymentSummary({ order }: PanelProps) {
  const plan = planOf(order);
  if (!plan) {
    return <p className="field-hint">شرایط پرداخت هنوز تعیین نشده است (در مرحله ۱ یا مالی قابل تنظیم است).</p>;
  }
  return (
    <div className="card" aria-label="شرایط پرداخت پیشنهادی">
      <p className="field-hint">
        شرایط پرداخت: <b>{plan.label}</b> — جمع برنامه:{" "}
        <span dir="ltr">{formatToman(plan.sum)} تومان</span>
      </p>
      <ul className="stack gap-1">
        {plan.rows.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="pf-k">{toFaDigits(i + 1)}</span>
            <b>{PAYMENT_KIND_LABELS[r.kind] ?? r.kind}</b>
            <span dir="ltr">{formatToman(r.amount)} تومان</span>
            <span className="field-hint">{r.due ?? "—"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** بدنه‌ی مشترک پنل: عنوان، خطای سرور و فرم. */
function PanelShell({
  title,
  description,
  error,
  children,
}: {
  title: string;
  description?: string;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="card os-sec is-act">
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="h3">{title}</h2>
          {description ? <p className="field-hint">{description}</p> : null}
        </div>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        {children}
      </div>
    </section>
  );
}

/** اعتبارسنجی کلاینت با همان اسکیمای سرور (R-13) — خطای هر فیلد. */
function validate(payload: StageAction): Record<string, string> | null {
  const parsed = stageActionSchema.safeParse(payload, { error: faErrorMap as never });
  if (parsed.success) return null;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_";
    if (!fields[key]) fields[key] = issue.message || "مقدار نامعتبر است.";
  }
  return fields;
}

/** مقدار عددی فیلد متن — رشته‌ی خالی/نامعتبر به NaN (خطای اعتبارسنجی). */
function num(v: string): number {
  return v.trim().length === 0 ? Number.NaN : Number(v);
}

// --- مرحله ۱: ارسال برای تأیید ------------------------------------------

function SubmitPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const accounts = useAccountsQuery({ page: 1, pageSize: 200, q: "", includeInactive: false });
  const [accountId, setAccountId] = useState(order.accountId ?? "");
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const needsAccount = !order.accountId;

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = {
      action: "submit",
      ...(needsAccount ? { accountId } : {}),
      note: note.trim(),
    };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="ارسال برای تأیید"
      description="پیش‌فاکتور به مدیر فروش / مدیریت ارسال می‌شود. مشتری در این مرحله اجباری است."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        {needsAccount ? (
          <div className="field">
            <label className="field-label" htmlFor="submit-account">
              مشتری (حساب)
            </label>
            <select
              id="submit-account"
              className="select"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              disabled={pending}
              required
            >
              <option value="">— انتخاب کنید —</option>
              {accounts.data?.items.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name.length > 0 ? a.name : a.id}
                </option>
              ))}
            </select>
            {fields.accountId ? (
              <p className="field-error" role="alert">
                {fields.accountId}
              </p>
            ) : null}
          </div>
        ) : null}
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" isLoading={pending}>
          ارسال برای تأیید
        </Button>
      </form>
    </PanelShell>
  );
}

// --- مراحل ۲/۳: نوار بررسی فشرده -----------------------------------------

/**
 * نوار بررسی مدیر فروش/مدیریت — تأیید و بازگشت در یک نوار کوچک
 * (فاز ۱۰: دکمه‌های بزرگ قبلی فضای زیادی می‌گرفتند).
 */
function ReviewBar({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [returning, setReturning] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});

  const approve = (): void => {
    setFields({});
    const payload: StageAction = { action: "approve", note: note.trim() };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  const doReturn = (): void => {
    setFields({});
    const payload: StageAction = {
      action: "return",
      reason: reason.length > 0 ? reason : undefined,
      note: note.trim(),
    };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <section className="card os-sec is-act">
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="h3">
            {order.stage === 2 ? "بررسی مدیر فروش" : "تأیید مدیریت"}
          </h2>
          <p className="field-hint">
            {order.stage === 2
              ? "تأیید شما پیش‌فاکتور را برای تأیید مدیریت می‌فرستد؛ برگشت، آن را برای اصلاح به کارشناس برمی‌گرداند."
              : "تأیید شما پیش‌فاکتور را برای ارسال به مشتری آماده می‌کند."}
          </p>
        </div>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        <PaymentSummary order={order} />
        <div className="field">
          <label className="field-label" htmlFor="review-note">
            یادداشت (اختیاری)
          </label>
          <input
            id="review-note"
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={pending}
          />
        </div>
        {returning ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="field grow">
              <label className="field-label" htmlFor="return-reason">
                دلیل بازگشت
              </label>
              <select
                id="return-reason"
                className="select"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={pending}
              >
                <option value="">— دلایل آماده —</option>
                {BACK_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <Button type="button" size="sm" variant="danger" isLoading={pending} onClick={doReturn}>
              بازگرداندن برای اصلاح
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setReturning(false)} disabled={pending}>
              انصراف
            </Button>
          </div>
        ) : null}
        <div className="toolbar" aria-label="تصمیم بررسی">
          <Button type="button" size="sm" isLoading={pending} onClick={approve}>
            {order.stage === 2 ? "تأیید و ارسال به مدیریت" : "تأیید و آماده ارسال"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setReturning((v) => !v)}
            disabled={pending}
          >
            برگشت برای اصلاح
          </Button>
        </div>
      </div>
    </section>
  );
}

// --- مرحله ۴: ارسال برای مشتری -------------------------------------------

function SendPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const toast = useToast();
  const print = usePrintTokenMutation();
  const details = useOrderDetailQuery(order.id, "invoice");
  const account = useAccountQuery(order.accountId ?? null);
  const channels = useQuery({ queryKey: ["orders", "send-channels"], queryFn: () => apiFetch<{ items: string[] }>("/api/orders/send-channels") });
  const [selected, setSelected] = useState(["پیامک (لینک PDF)", "واتساپ"]);
  const [url, setUrl] = useState("");
  const [localError, setLocalError] = useState("");
  const total = details.data && "calc" in details.data ? details.data.calc.total : "calc" in order ? order.calc.total : null;
  const previewPath = "/print/orders/" + encodeURIComponent(order.id);
  const contact = account.data?.contacts.find(({ id }) => id === order.contactId) ?? account.data?.contacts[0];
  const phone = contact?.phone || account.data?.phones[0]?.number || "";
  const active = (channels.data?.items ?? []).filter((channel) => selected.includes(channel));
  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setLocalError("");
    const via = [...new Set(active.map((channel): SendVia =>
      channel.startsWith("پیامک") ? "sms" : channel === "ایمیل" ? "email" : "chat"))];
    const payload: StageAction = { action: "send", via, channels: active };
    const bad = validate(payload);
    if (bad) { setLocalError("حداقل یک راه ارسال را انتخاب کنید"); return; }
    run(payload);
  };

  async function share(copy: boolean) {
    setLocalError("");
    const preview = copy ? null : window.open("about:blank", "_blank");
    if (preview) preview.opener = null;
    try {
      const { token } = await print.mutateAsync({ id: order.id, view: "invoice" });
      const path = new URL(previewPath + "?t=" + encodeURIComponent(token), window.location.origin).href;
      setUrl(path);
      if (copy) {
        await navigator.clipboard.writeText(path);
        toast.push("لینک کپی شد", "success");
      } else if (preview) preview.location.replace(path);
      else window.location.assign(path);
    } catch (failure) {
      preview?.close();
      setLocalError(failure instanceof Error ? failure.message : "دریافت لینک پیش‌فاکتور انجام نشد.");
    }
  }

  return <form className="rv customer-send" onSubmit={handleSubmit} noValidate>
    <section className="rv-box">
      <h4><i>۱</i>پیش‌فاکتوری که مشتری می‌بیند</h4>
      <div className="os-link">
        <span className="ltr">{url || previewPath}</span>
        <button type="button" className="btn btn-sm" disabled={print.isPending} data-customer-preview onClick={() => void share(false)}>
          <Icon name="print" size="icon-sm" /> دیدن / PDF
        </button>
        <button type="button" className="btn btn-sm" data-copy disabled={print.isPending} onClick={() => void share(true)}>
          <Icon name="clipboard" size="icon-sm" /> کپی لینک
        </button>
      </div>
      <p className="hint">مشتری با این لینک پیش‌فاکتور را می‌بیند و PDF آن را دانلود می‌کند.
        {total === null ? null : <> جمع کل <b>{invoiceAmount(total)}</b> تومان</>}</p>
    </section>
    <section className="rv-box">
      <h4><i>۲</i>از چه راهی می‌فرستید؟</h4>
      <div className="ad-row">
        {(channels.data?.items ?? []).map((channel) => <label className="ad-o" key={channel}>
          <input type="checkbox" name="sv" value={channel} checked={selected.includes(channel)} disabled={pending}
            onChange={(event) => {
              const checked = event.target.checked;
              setSelected((values) => checked ? [...values, channel] : values.filter((value) => value !== channel));
            }} /><span>{channel}</span>
        </label>)}
      </div>
      {channels.isError ? <button className="btn btn-sm" type="button" onClick={() => void channels.refetch()}>تلاش دوباره</button> : null}
      <div className="grid2">
        <label className="field"><span>شماره گیرنده{contact?.name ? ` (${contact.name})` : ""}</span>
          <input className="input ltr" id="sv-p" key={phone} defaultValue={formatPhoneFa(phone)} />
        </label>
        <label className="field"><span>ایمیل (اگر ایمیل انتخاب شده)</span>
          <input className="input ltr" id="sv-e" key={account.data?.email ?? ""} defaultValue={account.data?.email ?? ""} />
        </label>
      </div>
    </section>
    <section className="rv-box rv-dec">
      <h4><i>۳</i>فرستادید؟</h4>
      <p className="hint">بعد از فرستادن، این دکمه را بزنید. پرونده می‌رود به «منتظر تأیید مشتری» و فردا یادآور پیگیری برایتان ثبت می‌شود.</p>
      <div className="os-bar"><button type="submit" className="btn btn-primary btn-lg" data-sendnow
        disabled={pending || channels.isPending}><Icon name="send" size="icon-sm" /> ارسال شد — منتظر جواب مشتری</button></div>
      {localError || error ? <p className="field-error" role="alert">{localError || error}</p> : null}
    </section>
  </form>;
}

// --- مرحله ۵: قطعی‌سازی ---------------------------------------------------

// --- مرحله ۶: پذیرش تولید ------------------------------------------------

function PacceptPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const today = order.prod?.start ?? "";
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(order.prod?.end ?? "");
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = {
      action: "paccept",
      start,
      end,
      note: note.trim(),
    };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="پذیرش تولید"
      description="زمان‌بندی تولید را ثبت کنید — پایان باید بعد از شروع باشد."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <JalaliDateInput
            id="paccept-start"
            label="شروع تولید"
            value={start}
            onChange={setStart}
            error={fields.start}
            disabled={pending}
            required
          />
          <JalaliDateInput
            id="paccept-end"
            label="پایان تولید"
            value={end}
            onChange={setEnd}
            error={fields.end}
            disabled={pending}
            required
          />
        </div>
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" isLoading={pending}>
          ثبت پذیرش تولید
        </Button>
      </form>
    </PanelShell>
  );
}

// --- مرحله ۷: تولید ------------------------------------------------------

function ProductionPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const handleStart = (): void => {
    setFields({});
    run({ action: "startProduction" });
  };

  const handleMade = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = { action: "made", note: note.trim() };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="تولید"
      description="شروع تولید فقط زمان تولید را ثبت می‌کند و مرحله را تغییر نمی‌دهد."
      error={error}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2 items-center">
          <Button
            type="button"
            variant="ghost"
            onClick={handleStart}
            disabled={pending || (order.prod?.startedAt ?? null) !== null}
            isLoading={pending}
          >
            شروع تولید
          </Button>
          {(order.prod?.startedAt ?? null) !== null ? (
            <span className="field-hint">تولید آغاز شده است.</span>
          ) : null}
        </div>
        <form className="stack gap-3" onSubmit={handleMade} noValidate>
          <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
          <Button type="submit" isLoading={pending}>
            پایان تولید → کنترل کیفیت
          </Button>
        </form>
      </div>
    </PanelShell>
  );
}

// --- مرحله ۸: کنترل کیفیت ------------------------------------------------

function QcPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [good, setGood] = useState("");
  const [waste, setWaste] = useState("0");
  const [why, setWhy] = useState("");
  const [note, setNote] = useState("");
  const [checks, setChecks] = useState<QcCheckKey[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});

  const toggleCheck = (key: QcCheckKey): void => {
    setChecks((list) => (list.includes(key) ? list.filter((c) => c !== key) : [...list, key]));
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = {
      action: "qc",
      good: num(good),
      waste: num(waste),
      why: why.trim(),
      note: note.trim(),
      checks,
    };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="کنترل کیفیت"
      description="تعداد تولید و ضایعات را وارد کنید — دلیل ضایعات وقتی بزرگ‌تر از صفر است اجباری می‌شود."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="qc-good"
            name="good"
            label="تعداد تولید شده"
            type="number"
            min={1}
            value={good}
            onChange={(e) => setGood(e.target.value)}
            error={fields.good}
            disabled={pending}
            dir="ltr"
          />
          <Input
            id="qc-waste"
            name="waste"
            label="تعداد ضایعات"
            type="number"
            min={0}
            value={waste}
            onChange={(e) => setWaste(e.target.value)}
            error={fields.waste}
            disabled={pending}
            dir="ltr"
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="qc-why">
            دلیل ضایعات
          </label>
          <textarea
            id="qc-why"
            className="textarea"
            rows={2}
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            disabled={pending}
          />
          {fields.why ? (
            <p className="field-error" role="alert">
              {fields.why}
            </p>
          ) : null}
        </div>
        <fieldset className="stack gap-2">
          <legend className="field-label">چک‌لیست کیفیت</legend>
          {QC_CHECKS.map((c) => (
            <label key={c} className="flex gap-2 items-center">
              <input
                type="checkbox"
                checked={checks.includes(c)}
                onChange={() => toggleCheck(c)}
                disabled={pending}
              />
              <span>{c}</span>
            </label>
          ))}
        </fieldset>
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" isLoading={pending}>
          ثبت کنترل کیفیت → بار
        </Button>
      </form>
    </PanelShell>
  );
}

// --- مرحله ۹: دریافت بار -------------------------------------------------

function ReceivePanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = { action: "receive", note: note.trim() };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="دریافت بار"
      description="رسید بار را ثبت کنید — این مرحله را به تأیید دریافت منتقل نمی‌کند."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" variant="ghost" isLoading={pending}>
          ثبت رسید بار
        </Button>
      </form>
    </PanelShell>
  );
}

/**
 * قبول در انبار دپو — ۹→۱۰ (daccept — order.js:536-561).
 *
 * جدول اقلام (itemsStock — order.js:557): مقدار سفارش، رزرو برای این
 * سفارش (o.resv) و موجودی آزاد دپو. اگر قلمی کامل رزرو نشده باشد و
 * موجودی آزاد هم کافی نباشد، هشدار کسری نشان داده می‌شود و دکمه
 * غیرفعال می‌شود (data-daccept با lack — order.js:548) — سرویس هم در
 * صورت کسری ۴۰۰ برمی‌گرداند.
 */
function DacceptPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  // موجودی آزاد دپو برای اقلام این سفارش (app/core.js:213)
  const stock = useStockQuery("depot");
  const stockOf = (productId: string): number | null => {
    const row = stock.data?.find((r) => r.itemId === productId);
    return row && "free" in row ? row.free : null;
  };

  const resv = order.resv ?? {};
  const lack: string[] = [];
  for (const it of order.items) {
    const reserved = resv[it.productId] ?? 0;
    if (reserved >= it.qty) continue;
    const free = stockOf(it.productId) ?? 0;
    if (free + reserved < it.qty) lack.push(`${it.productName} (${toFaDigits(it.qty - reserved - free)} کم)`);
  }

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = { action: "daccept", note: note.trim() };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="تأیید دریافت"
      description="بار دریافت شد و سفارش به آماده‌سازی می‌رود."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        <div className="table-wrap">
          <table className="tbl">
            <caption className="sr-only">اقلام سفارش و رزرو</caption>
            <thead>
              <tr>
                <th scope="col">محصول</th>
                <th scope="col">مقدار سفارش</th>
                <th scope="col">رزرو برای این سفارش</th>
                <th scope="col">موجودی آزاد دپو</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((it) => (
                <tr key={it.id}>
                  <td><b>{it.productName}</b><small className="ltr">{it.productCode}</small></td>
                  <td><span dir="ltr">{toFaDigits(it.qty)} {it.unit}</span></td>
                  <td><span dir="ltr">{toFaDigits(resv[it.productId] ?? 0)} {it.unit}</span></td>
                  <td><span dir="ltr">{stockOf(it.productId) !== null ? toFaDigits(stockOf(it.productId) as number) : "—"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lack.length ? (
          <p className="field-error" role="alert">
            هنوز همه اقلام در انبار نیست — {lack.join("، ")}
          </p>
        ) : null}
        {order.agencyShort && order.agencyShort.length > 0 ? (
          <p className="text-muted">
            کسری کالای نمایندگی باید خریده شود:{" "}
            {order.agencyShort.map((a) => {
              const p = order.items.find((x) => x.productId === a.productId);
              return `${p?.productName ?? a.productId} (${toFaDigits(a.qty)})`;
            }).join("، ")}
          </p>
        ) : null}
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" isLoading={pending} disabled={lack.length > 0}>
          تأیید دریافت → آماده‌سازی
        </Button>
      </form>
    </PanelShell>
  );
}

// --- مرحله ۱۰: آماده‌سازی -------------------------------------------------

function PrepPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [packs, setPacks] = useState("");
  const [note, setNote] = useState("");
  const [checks, setChecks] = useState<PrepCheckKey[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});

  const toggleCheck = (key: PrepCheckKey): void => {
    setChecks((list) => (list.includes(key) ? list.filter((c) => c !== key) : [...list, key]));
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = {
      action: "prep",
      packs: num(packs),
      note: note.trim(),
      checks,
    };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="آماده‌سازی بار"
      description="تمام موارد چک‌لیست باید تیک بخورند — سفارش بعد از آن به تحویل می‌رود."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        <Input
          id="prep-packs"
          name="packs"
          label="تعداد بسته‌ها"
          type="number"
          min={1}
          value={packs}
          onChange={(e) => setPacks(e.target.value)}
          error={fields.packs}
          disabled={pending}
          dir="ltr"
        />
        <fieldset className="stack gap-2">
          <legend className="field-label">چک‌لیست آماده‌سازی</legend>
          {PREP_CHECKS.map((c) => (
            <label key={c} className="flex gap-2 items-center">
              <input
                type="checkbox"
                checked={checks.includes(c)}
                onChange={() => toggleCheck(c)}
                disabled={pending}
              />
              <span>{c}</span>
            </label>
          ))}
          {fields.checks ? (
            <p className="field-error" role="alert">
              {fields.checks}
            </p>
          ) : null}
        </fieldset>
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" isLoading={pending}>
          ثبت آماده‌سازی → تحویل
        </Button>
      </form>
    </PanelShell>
  );
}

// --- مرحله ۱۱: تحویل -----------------------------------------------------

function DeliverPanel({ order }: PanelProps) {
  const { run, pending, error } = useStageAction(order.id);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFields({});
    const payload: StageAction = { action: "deliver", to: to.trim(), note: note.trim() };
    const bad = validate(payload);
    if (bad) {
      setFields(bad);
      return;
    }
    run(payload);
  };

  return (
    <PanelShell
      title="تحویل به مشتری"
      description="نام تحویل‌گیرنده اجباری است — سفارش پس از تحویل تسویه و بسته می‌شود."
      error={error}
    >
      <form className="stack gap-3" onSubmit={handleSubmit} noValidate>
        <Input
          id="deliver-to"
          name="to"
          label="تحویل‌گیرنده"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          error={fields.to}
          disabled={pending}
        />
        <NoteField value={note} onChange={setNote} disabled={pending} error={fields.note} />
        <Button type="submit" isLoading={pending}>
          ثبت تحویل و بستن سفارش
        </Button>
      </form>
    </PanelShell>
  );
}

// --- فیلد مشترک یادداشت ---------------------------------------------------

function NoteField({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  error?: string;
}) {
  return (
    <div className="field">
      <label className="field-label" htmlFor="stage-note">
        یادداشت
      </label>
      <textarea
        id="stage-note"
        className="textarea"
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
