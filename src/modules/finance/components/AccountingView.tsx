"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { diffDays, parseJalali } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import { useRouteDraft } from "@core/utils/useRouteDraft";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { invoiceAmount, invoiceDate, normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import type { AccountingChequeCommand } from "../schemas/accounting.schema";
import type { AccountingChequeDetails, AccountingDirection, AccountingMethod, AccountingRow } from "../types/accounting.types";
import { PayrollPanel } from "./PayrollPanel";

const tehranTime = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hour12: false });
const methods: Record<AccountingMethod, string> = {
  cash: "نقد / انتقال بانکی", credit: "واریز بعدی", cheque: "چک",
  delivery: "هنگام تحویل", card: "کارت‌خوان", transfer: "انتقال بانکی", payroll: "حقوق",
};
const accountingTabs = {
  due: [["pending", "در انتظار سررسید"], ["past", "سررسید گذشته"]],
  checks: [["incomplete", "نیاز به تکمیل اطلاعات"], ["registration", "در انتظار ثبت صیاد"]],
} as const;
const titles = { rec: "حساب‌های دریافتنی", pay: "حساب‌های پرداختنی", "rec-c": "چک‌های دریافتنی", "pay-c": "چک‌های پرداختنی" };
export type AccountingHash = keyof typeof titles;

const money = (amount: number) => invoiceAmount(amount) + " تومان";
const dateLabel = (value: string | null | undefined) => value ? toFaDigits(value) : "—";
const dueLabel = (row: AccountingRow) => row.due ? dateLabel(row.due) : row.kind === "delivery" ? "هنگام تحویل" : "موعد ثبت نشده";
const chequeLabel = (row: AccountingRow) => `چک ${toFaDigits(row.chequeIndex)} از ${toFaDigits(row.chequeCount)}`;
const complete = (details: AccountingChequeDetails | null) => Boolean(details && /^\d{16}$/.test(toEnDigits(details.sayad))
  && details.bank.trim() && details.serial.trim() && details.issuer.trim() && details.beneficiary.trim());

function daysUntil(due: string | null, today: string) {
  const until = parseJalali(due);
  const from = parseJalali(today);
  return until && from ? diffDays(from, until) : null;
}

function timeLabel(row: AccountingRow, today: string, checks: boolean) {
  const days = daysUntil(row.due, today);
  if (days === null) return checks ? "موعد ثبت نشده" : "—";
  if (days === 0) return "امروز";
  return toFaDigits(Math.abs(days)) + (checks ? days > 0 ? " روز مانده" : " روز گذشته" : " روز");
}

function accountingHref(direction: AccountingDirection, checks: boolean, row: AccountingRow, today: string) {
  const query = new URLSearchParams({ row: row.key });
  if (!checks) query.set("tab", row.due && row.due < today ? "past" : "pending");
  return `/finance?${query}#${direction}${checks ? "-c" : ""}`;
}

function AccountTable({ columns, rows }: { columns: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return <table className="data-table account-table">
    <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, cells }) => <tr key={key}>
      {columns.map((label, index) => <td key={label} data-label={label}><div>{cells[index]}</div></td>)}
    </tr>)}</tbody>
  </table>;
}

function Summary({ entries }: { entries: [string, ReactNode][] }) {
  return <dl className="account-summary">
    {entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function AccountingDetails({ row, direction, today, checks, editable, close }: {
  row: AccountingRow; direction: AccountingDirection; today: string; checks: boolean; editable: boolean; close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { modal.current?.showModal(); }, []);
  const out = direction === "pay";
  const payroll = row.kind === "payroll";
  const details = row.details;
  const [editing, setEditing] = useState(editable && !complete(details));
  const [draft, setDraft] = useState(details);
  const queryClient = useQueryClient();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: (command: AccountingChequeCommand) => apiFetch("/api/finance/accounting", { method: "POST", json: command }),
    onSuccess: (_data, command) => {
      void queryClient.invalidateQueries({ queryKey: ["finance", "accounting"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.buys.all });
      toast.push(command.action === "register" ? `ثبت صیاد چک ${toFaDigits(row.documentId)} تأیید شد.` : `اطلاعات چک ${toFaDigits(row.documentId)} ذخیره شد.`, "success");
      modal.current?.close();
    },
  });
  const command = { key: row.key, direction, revision: details?.revision ?? 0, amount: row.amount, due: row.due };
  const sayad = toEnDigits(draft?.sayad);
  const idError = draft?.sayad && !/^\d{16}$/.test(sayad) ? "شناسه صیادی باید ۱۶ رقم باشد." : "";
  const patch = (value: Partial<AccountingChequeDetails>) => setDraft((prior) => prior && { ...prior, ...value });
  const heading = payroll ? `حقوق · ${row.party}`
    : checks ? (editing ? "تکمیل چک " : "مشاهده چک ") + (out ? "پرداختنی" : "دریافتی")
      : <>{row.party} · <bdi>{toFaDigits(row.documentId)}</bdi></>;

  const fields = [
    ["sayad", "شناسه صیادی"], ["bank", out ? "بانک یا حساب صادرکننده" : "بانک"], ["serial", "شماره برگ"],
    ["issuer", "نام صادرکننده"], ["beneficiary", "در وجه / نام ذی‌نفع"],
  ] as const;
  return <dialog id="details" className={`wide account-dialog${checks ? " check-detail-dialog" : ""}${payroll ? " account-payroll-dialog" : ""}`}
    ref={modal} onClose={close} aria-labelledby="dialog-title">
    <header className="dialog-head"><h2 id="dialog-title">{heading}</h2>
      <button className="btn subtle" data-close="" type="button" aria-label="بستن" onClick={() => modal.current?.close()}>×</button>
    </header>
    {payroll ? <div className="account-payroll-frame" aria-label="پرداخت و سوابق حقوق">
      <PayrollPanel canEdit={editable} embedded={{
        id: row.documentId, pay: editable && (row.available ?? 0) > 0, close: () => modal.current?.close(),
      }} />
    </div> : <div className="dialog-body">
      {checks && details && draft ? <>
        <p className="check-context">{row.party} · {out ? "خرید" : "فاکتور"} <bdi>{toFaDigits(row.documentId)}</bdi> · {chequeLabel(row)}</p>
        <Summary entries={[["مبلغ توافق‌شده", money(row.amount)], ["سررسید توافق‌شده", dueLabel(row) + " · " + timeLabel(row, today, true)]]} />
        <form id="check-form" noValidate onSubmit={(event) => {
          event.preventDefault();
          if (editing && editable && complete(draft)) mutation.mutate({
            ...command, action: "save",
            details: { sayad, bank: draft.bank, serial: draft.serial, issuer: draft.issuer, beneficiary: draft.beneficiary,
              handAt: draft.handAt, note: draft.note },
          });
        }}>
          <div className="account-check-fields">
            {fields.map(([key, label]) => <label className="field" key={key}>{label}
              <input name={key} value={draft[key]} readOnly={!editing} required={editing} maxLength={key === "sayad" ? 16 : 128}
                inputMode={key === "sayad" ? "numeric" : undefined} dir={key === "sayad" ? "ltr" : undefined}
                aria-invalid={key === "sayad" && Boolean(idError) || undefined}
                aria-describedby={key === "sayad" ? "sayad-error" : undefined} onChange={(event) => patch({ [key]: event.target.value })} />
              {key === "sayad" && <small id="sayad-error" className="error" role="alert">{idError}</small>}
            </label>)}
            <label className="field">{out ? "تاریخ تحویل برگ" : "تاریخ دریافت برگ"}
              {editing ? <JalaliDatePicker id="check-hand" value={draft.handAt ?? ""} onChange={(value) => patch({ handAt: value || null })} />
                : <span>{dateLabel(draft.handAt)}</span>}
            </label>
            <label className="field">یادداشت<textarea name="note" rows={1} readOnly={!editing}
              value={draft.note} maxLength={500} onChange={(event) => patch({ note: event.target.value })} /></label>
          </div>
          <Summary entries={[
            ["ثبت در صیاد", details.registeredAt ? "ثبت‌شده · " + invoiceDate(details.registeredAt) : "ثبت نشده"],
            ["تاریخ " + (out ? "پرداخت واقعی" : "وصول واقعی"), row.transactions.flatMap((receipt) => receipt.clearanceDate ? [dateLabel(receipt.clearanceDate)] : []).join("، ") || "ثبت نشده"],
          ]} />
          <Summary entries={[
            ["وضعیت اطلاعات", complete(details) ? "کامل" : "ناقص"],
            [out ? "تحویل برگ" : "دریافت برگ", details.handAt ? out ? "تحویل‌شده" : "دریافت‌شده" : out ? "در انتظار تحویل" : "در انتظار دریافت"],
            ["وضعیت مالی", row.remaining === 0 ? "تسویه‌شده" : row.due && row.due < today ? "سررسید گذشته" : "در انتظار سررسید"],
          ]} />
          {!editing && <p className="hint">{details.updatedAt
            ? `آخرین ثبت · ${details.updatedBy || "—"} · ${invoiceDate(details.updatedAt)}، ${tehranTime.format(details.updatedAt)}`
            : "زمان و نام تکمیل‌کننده برای این برگ ثبت نشده است."}</p>}
          <p id="check-error" className="error" role="alert">{mutation.error?.message}</p>
          <div className="actions">
            {!editing && editable && !details.registeredAt && <>
              <button type="button" className="btn primary" data-register-check="" disabled={mutation.isPending}
                onClick={() => mutation.mutate({ ...command, action: "register" })}>تأیید ثبت در صیاد</button>
              <button type="button" className="btn" data-edit-check="" onClick={() => setEditing(true)}>اصلاح مشخصات</button>
            </>}
            {editing && <button type="submit" className="btn primary" disabled={!complete(draft) || mutation.isPending}>ذخیره اطلاعات چک</button>}
            <button type="button" className="btn" data-close="" onClick={() => modal.current?.close()}>{editing ? "انصراف" : "بستن"}</button>
            <Link className="btn subtle" href={accountingHref(direction, false, row, today)}>مشاهده تعهد</Link>
          </div>
        </form>
      </> : <>
        <Summary entries={[["مبلغ تعهد", money(row.amount)], [out ? "پرداخت‌شده" : "وصول‌شده", money(row.paid)], ["مانده", money(row.remaining)], ["موعد", dueLabel(row)]]} />
        <h3>ثبت‌های مرتبط</h3>
        {row.transactions.length ? <AccountTable columns={["روش", "مبلغ", "تاریخ ثبت", "وضعیت"]}
          rows={row.transactions.map((receipt) => ({ key: receipt.id, cells: [
            methods[receipt.kind], money(receipt.amount), dateLabel(receipt.date),
            receipt.kind === "cheque" ? receipt.settled ? "تسویه‌شده" : "در انتظار تسویه"
              : receipt.kind === "credit" && !receipt.settled ? "تعهد باز" : "ثبت‌شده",
          ] }))} /> : <p className="empty-state">ثبت مالی مرتبطی وجود ندارد.</p>}
        {row.kind === "cheque" && <Link className="btn" href={accountingHref(direction, true, row, today)}>مشاهده چک</Link>}
      </>}
    </div>}
  </dialog>;
}

export function AccountingView({ view, editable }: { view: AccountingHash; editable: boolean }) {
  const checks = view.endsWith("-c");
  const direction = view.startsWith("pay") ? "pay" : "rec";
  const out = direction === "pay";
  const search = useSearchParams();
  const [tab, setTab] = useRouteDraft(checks ? search.get("queue") === "registration" ? "registration" : "incomplete"
    : search.get("tab") === "past" ? "past" : "pending");
  const [selected, setSelected] = useRouteDraft(search.get("row"));
  const [needle, setNeedle] = useState("");
  const query = useQuery({
    queryKey: ["finance", "accounting", direction],
    queryFn: () => apiFetch<{ rows: AccountingRow[]; today: string }>(`/api/finance/accounting?direction=${direction}`),
  });
  const today = query.data?.today ?? "";
  const q = normalizeInvoiceSearch(needle);
  const rows = (query.data?.rows ?? []).filter((row) => {
    if (q && ![row.party, row.documentId, checks ? row.details?.sayad : ""].some((value) => value && normalizeInvoiceSearch(value).includes(q))) return false;
    if (checks) return row.kind === "cheque" && !row.details?.registeredAt && ((tab === "registration") === complete(row.details));
    return row.remaining > 0 && ((tab === "past") === Boolean(row.due && row.due < today));
  }).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const active = query.data?.rows.find((row) => row.key === selected && (!checks || row.kind === "cheque"));
  const searchLabel = checks ? "طرف حساب، شماره سند یا شناسه صیادی" : out ? "طرف حساب، نام کارمند یا شماره سند" : "مشتری یا شماره فاکتور";
  const columns = checks ? [out ? "طرف خرید" : "مشتری", out ? "شماره خرید" : "شماره فاکتور", "ردیف چک", "مبلغ (تومان)", "سررسید", "مانده تا سررسید / تأخیر", "وضعیت ثبت صیاد", "اقدام"]
    : [out ? "طرف حساب" : "مشتری", out ? "شماره سند" : "شماره فاکتور", out ? "بابت / روش پرداخت" : "روش دریافت", "مانده (تومان)", "تاریخ سررسید", tab === "past" ? "روزهای تأخیر" : "زمان باقی‌مانده", "بررسی"];
  const empty = checks && needle ? "چکی با این جست‌وجو پیدا نشد." : checks ? tab === "registration" ? "چکی در انتظار ثبت صیاد نیست." : "چکی برای تکمیل اطلاعات باقی نمانده است." : "موردی برای نمایش پیدا نشد.";
  return <div className={`accounting-page${checks ? " checks-page" : ""}`}>
    <div className="page-head"><div className="title-group"><h1>{titles[view]}</h1></div></div>
    <div className="account-tabs" role="group" aria-label="انتخاب نما">
      {accountingTabs[checks ? "checks" : "due"].map(([value, label]) =>
        <button type="button" className="btn" data-account-tab={value} key={value} aria-pressed={value === tab} onClick={() => setTab(value)}>{label}</button>)}
    </div>
    <div className={checks ? "account-tools check-search-tools" : "account-tools"}>
      <input id="account-search" type="search" aria-label={searchLabel} placeholder={searchLabel} value={needle} onChange={(event) => setNeedle(event.target.value)} />
      <button className="btn subtle reset-toolbar" type="button" data-reset-toolbar="" onClick={() => setNeedle("")}>پاک کردن فیلترها</button>
    </div>
    <div id="account-results" aria-live="polite">
      {query.isPending ? <LoadingState label="بارگذاری حسابداری…" />
        : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          : rows.length ? <AccountTable columns={columns} rows={rows.map((row) => {
            const populated = complete(row.details);
            const payroll = row.kind === "payroll";
            const available = row.available ?? 0;
            const action = checks ? populated ? "بررسی و تأیید ثبت" : "تکمیل اطلاعات"
              : payroll ? editable && available > 0 ? "پرداخت حقوق" : "مشاهدهٔ حقوق" : "بررسی";
            const amount = checks ? row.amount : row.remaining;
            return { key: row.key, cells: [
              row.party, <bdi key="id">{toFaDigits(row.documentId)}</bdi>, checks ? chequeLabel(row) : methods[row.kind],
              <Fragment key="amount">{invoiceAmount(amount)}{payroll && available < row.remaining
                && <small className="muted account-payroll-pending">چک در انتظار وصول: {invoiceAmount(row.remaining - available)}</small>}</Fragment>,
              dueLabel(row), timeLabel(row, today, checks),
              ...(checks ? [<span key="state" className={populated ? "pill" : "pill amber"}>{populated ? "در انتظار ثبت" : "اطلاعات ناقص"}</span>] : []),
              <button key="action" className={checks && !populated ? "btn primary" : "btn"} data-open-row={row.key}
                type="button" onClick={() => setSelected(row.key)}>{action}</button>,
            ] };
          })} /> : <p className="empty-state">{empty}</p>}
    </div>
    {active && <AccountingDetails key={active.key} row={active} checks={checks} direction={direction} today={today} editable={editable}
      close={() => setSelected(null)} />}
  </div>;
}
