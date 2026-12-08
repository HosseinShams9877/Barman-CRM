"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, DataTable, Dialog, MoneyInput } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { JalaliDateInput } from "@components/shared";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { addDays, daysInMonth, diffDays, formatJalaliIso, instantToJalaliIso, JALALI_MAX_YEAR, parseJalali } from "@core/calendar";
import { formatToman, formatTomanInput, parseTomanInputToRial, toEnDigits, toFaDigits } from "@core/formatting";
import { invoiceAmount } from "@modules/orders/lib/invoiceDisplay";
import { useStaff } from "@modules/admin/hooks/useStaff";
import { effectiveRates, payModes, type PayMode, type StaffDirectory } from "@modules/admin/schemas/staff.schema";
import type { PayrollCommand } from "../schemas/payroll.schema";
import type { PayrollRow } from "../types/payroll.types";

type View = { kind: "create" } | { kind: "details" | "correct" | "pay" | "clear"; id: string; paymentId?: string };
const today = () => instantToJalaliIso(Date.now());
function money(amount: number) { return invoiceAmount(amount) + " تومان"; }
function errorMessage(error: unknown) { return error instanceof Error ? error.message : "ثبت اطلاعات انجام نشد."; }
function period(row: PayrollRow) { return toFaDigits(row.start) + " تا " + toFaDigits(row.end); }

function usePayrollMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (command: PayrollCommand) => apiFetch<PayrollRow>("/api/finance/payroll", { method: "POST", json: command }),
    onSuccess: (row) => {
      client.setQueryData<{ items: PayrollRow[] }>(queryKeys.finance.payroll(), (old) => ({
        items: [row, ...(old?.items.filter((item) => item.id !== row.id) ?? [])],
      }));
      void client.invalidateQueries({ queryKey: queryKeys.finance.all });
      void client.invalidateQueries({ queryKey: queryKeys.txns.all });
      void client.invalidateQueries({ queryKey: queryKeys.reports.all });
    },
  });
}

type EmbeddedPayroll = { id: string; pay: boolean; close: () => void };

export function PayrollPanel({ canEdit, embedded, createRequested, onCreateClose }: {
  canEdit: boolean; embedded?: EmbeddedPayroll; createRequested?: boolean; onCreateClose?: () => void;
}) {
  const query = useQuery({ queryKey: queryKeys.finance.payroll(), queryFn: () => apiFetch<{ items: PayrollRow[] }>("/api/finance/payroll") });
  const staff = useStaff(canEdit);
  const [internalView, setView] = useState<View | null>(() => embedded
    ? { kind: embedded.pay ? "pay" : "details", id: embedded.id }
    : null);
  const view = createRequested ? { kind: "create" as const } : internalView;
  const [settled, setSettled] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const reversed = Boolean(from && to && from > to);
  const rows = reversed ? [] : (query.data?.items ?? []).filter((row) =>
    (row.remaining <= 0) === settled && (!from || row.end >= from) && (!to || row.start <= to)
      && row.staffName.replace(/[يى]/g, "ی").replace(/ك/g, "ک").includes(search.trim().replace(/[يى]/g, "ی").replace(/ك/g, "ک")),
  ).sort((a,b) => b.start.localeCompare(a.start));
  const row = view && "id" in view ? query.data?.items.find((item) => item.id === view.id) : undefined;
  const totals = rows.reduce((sum, record) => [sum[0]! + record.net, sum[1]! + record.paid, sum[2]! + record.remaining], [0, 0, 0]);
  const showDetails = (record: PayrollRow) => { onCreateClose?.(); setView({ kind: "details", id: record.id }); };
  const closeView = () => { onCreateClose?.(); if (embedded) embedded.close(); else setView(null); };
  return (
    <section id={embedded ? undefined : "payroll"} className="stack gap-4" aria-label="حقوق">
      {!embedded && <>
      <div className="account-tabs" role="group" aria-label="وضعیت حقوق">
        <button type="button" className="btn" data-payroll-tab="pending" aria-pressed={!settled} onClick={() => setSettled(false)}>در انتظار پرداخت</button>
        <button type="button" className="btn" data-payroll-tab="settled" aria-pressed={settled} onClick={() => setSettled(true)}>تسویه‌شده</button>
        {canEdit && !onCreateClose ? <Button onClick={() => setView({ kind: "create" })}>ثبت حقوق</Button> : null}
      </div>
      <div className="account-tools card">
        <label className="field">از تاریخ<JalaliDatePicker id="payroll-from" label="از تاریخ" value={from} onChange={setFrom} /></label>
        <label className="field">تا تاریخ<JalaliDatePicker id="payroll-to" label="تا تاریخ" value={to} onChange={setTo} /></label>
        <input id="payroll-search" type="search" aria-label="جست‌وجوی نام پرسنل" placeholder="جست‌وجوی نام پرسنل" value={search} onChange={(event) => setSearch(event.target.value)} />
        <button type="button" className="btn subtle" data-reset-expenses="payroll" onClick={() => { setFrom(""); setTo(""); setSearch(""); }}>پاک کردن فیلترها</button>
      </div>
      <div id="payroll-result" aria-live="polite">
      {reversed ? <p className="error" role="alert">تاریخ پایان فیلتر قبل از شروع است.</p> : null}
      {query.isLoading ? <LoadingState label="بارگذاری حقوق…" /> : query.isError
        ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        : !reversed ? <>
          <dl className="account-summary">{["جمع حقوق خالص", "پرداخت‌شده", "مانده"].map((label, index) => <div key={label}><dt>{label}</dt><dd>{money(totals[index]!)}</dd></div>)}</dl>
          <DataTable className="data-table account-table" caption="فهرست حقوق" rows={rows} rowKey={(record) => record.id} empty="ردیف حقوقی برای این فیلتر ثبت نشده است." columns={[
            { key: "name", header: "نام پرسنل", render: (record) => record.staffName },
            { key: "period", header: "دورهٔ حقوق", render: period },
            { key: "net", header: "حقوق خالص (تومان)", render: (record) => invoiceAmount(record.net) },
            { key: "paid", header: "پرداخت‌شده", render: (record) => invoiceAmount(record.paid) },
            { key: "remaining", header: "مانده", render: (record) => invoiceAmount(record.remaining) },
            { key: "status", header: "وضعیت", render: (record) => <span className={record.remaining <= 0 ? "pill" : "pill amber"}>{record.remaining <= 0 ? "تسویه‌شده" : record.paid > 0 ? "پرداخت بخشی" : "در انتظار پرداخت"}</span> },
            { key: "actions", header: "جزئیات", render: (record) => <button type="button" className="btn" data-payroll-id={record.id} onClick={() => showDetails(record)}>جزئیات</button> },
          ]} />
        </> : null}
      </div>
      </>}
      {embedded && !row && (query.isPending ? <LoadingState label="بارگذاری حقوق…" />
        : <ErrorState message={query.error ? errorMessage(query.error) : "ردیف حقوق پیدا نشد."} onRetry={() => void query.refetch()} />)}
      {view?.kind === "create" || view?.kind === "correct" ? (
        staff.data ? <SalaryDialog key={view.kind} staff={staff.data} row={row} embedded={!!embedded} onClose={() => row ? showDetails(row) : closeView()} onSaved={showDetails} />
          : <Dialog open title="ثبت حقوق" embedded={!!embedded} onClose={closeView}>{staff.isError ? <ErrorState message={errorMessage(staff.error)} onRetry={() => void staff.refetch()} /> : <LoadingState label="بارگذاری کارکنان…" />}</Dialog>
      ) : null}
      {row && view?.kind === "details" ? <Dialog open size="lg" title={row.staffName + " · " + period(row)} embedded={!!embedded} onClose={closeView}>
        <div className="stack gap-4">
          <dl className="account-summary">
            {([["حقوق خالص", row.net], ["پرداخت‌شده", row.paid], ["مانده", row.remaining]] as const).map(([label, value]) =>
              <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}
          </dl>
          <details className="salary-breakdown"><summary>ریز محاسبه حقوق</summary>
            <p>{payModes[row.mode]} · حقوق پایه {money(row.base)} · کسورات {money(row.deduction)}</p>
            {row.mode !== "fixed" ? <p>کارکرد {toFaDigits(row.work ?? 0)} · نرخ واحد {money(row.rate ?? 0)}</p> : null}
            <ul>{row.benefits.map((benefit, index) => <li key={index}>{benefit.title} · {money(benefit.amount)}</li>)}</ul>
          </details>
          {row.available < row.remaining ? <p className="hint">چک در انتظار وصول: {money(row.remaining - row.available)} · قابل پرداخت: {money(row.available)}</p> : null}
          {row.note ? <p>{row.note}</p> : null}
          <h3 className="h3">سوابق پرداخت</h3>
          <div className="salary-payment-history"><DataTable rows={row.payments} rowKey={(entry) => entry.id} caption="سوابق پرداخت" empty="پرداختی برای این دوره ثبت نشده." columns={[
            { key: "date", header: "تاریخ ثبت", render: (entry) => <bdi className="salary-history-date">{toFaDigits(entry.date)}</bdi> },
            { key: "method", header: "روش", render: (entry) => entry.method === "cheque" ? "چک" : "نقد" },
            { key: "amount", header: "مبلغ (تومان)", render: (entry) => <bdi className="salary-history-amount">{invoiceAmount(entry.amount)}</bdi> },
            { key: "reference", header: "شمارهٔ پیگیری", render: (entry) => entry.reference || "—" },
            { key: "due", header: "سررسید", render: (entry) => entry.due ? toFaDigits(entry.due) : "—" },
            { key: "state", header: "وضعیت", render: (entry) => entry.method !== "cheque" ? <span className="pill">پرداخت‌شده</span>
              : entry.clearedOn ? <><span className="pill">وصول‌شده</span><small className="salary-clear-date"><bdi className="salary-history-date">{toFaDigits(entry.clearedOn)}</bdi></small></>
                : canEdit ? <button className="btn" type="button" data-clear-cheque={entry.id} onClick={() => setView({ kind: "clear", id: row.id, paymentId: entry.id })}>ثبت وصول چک</button> : "در انتظار وصول" },
          ]} /></div>
          {row.corrections.length ? <><h3 className="h3">سوابق اصلاح</h3><DataTable rows={row.corrections} rowKey={(entry) => entry.id} caption="سوابق اصلاح" columns={[
            { key: "date", header: "تاریخ", render: (entry) => toFaDigits(instantToJalaliIso(entry.at)) },
            { key: "reason", header: "دلیل", render: (entry) => entry.reason },
            { key: "before", header: "حقوق قبلی", render: (entry) => money(entry.before) },
            { key: "after", header: "حقوق اصلاح‌شده", render: (entry) => money(entry.after) },
          ]} /></> : null}
          {canEdit ? <div className="actions">
            {row.available > 0 ? <button type="button" className="btn primary" data-add-payment="" onClick={() => setView({ kind: "pay", id: row.id })}>ثبت پرداخت</button> : null}
            <button type="button" className="btn" data-edit-salary="" onClick={() => setView({ kind: "correct", id: row.id })}>اصلاح حقوق</button>
          </div> : null}
        </div>
      </Dialog> : null}
      {row && view?.kind === "pay" ? <PaymentDialog row={row} embedded={!!embedded} onClose={() => showDetails(row)} onSaved={showDetails} /> : null}
      {row && view?.kind === "clear" && view.paymentId ? <ClearDialog row={row} paymentId={view.paymentId} embedded={!!embedded} onClose={() => showDetails(row)} onSaved={showDetails} /> : null}
    </section>
  );
}

type SalaryProps = { row?: PayrollRow; embedded?: boolean; onClose: () => void; onSaved: (row: PayrollRow) => void };

function SalaryDialog({ staff, row, embedded, onClose, onSaved }: SalaryProps & { staff: StaffDirectory }) {
  const mutation = usePayrollMutation();
  const [staffId, setStaff] = useState(row?.staffId ?? "");
  const [mode, setMode] = useState<PayMode>(row?.mode ?? "fixed");
  const [base, setBase] = useState(row ? formatTomanInput(row.base) : "");
  const [work, setWork] = useState(row?.work?.toString() ?? "");
  const [rate, setRate] = useState(row?.rate ? formatTomanInput(row.rate) : "");
  const [benefits, setBenefits] = useState(() => row?.benefits.map((entry, index) => ({ ...entry, key: String(index), value: formatTomanInput(entry.amount) })) ?? []);
  const [deduction, setDeduction] = useState(row ? formatTomanInput(row.deduction) : "");
  const [start, setStart] = useState(row?.start ?? "");
  const [end, setEnd] = useState(row?.end ?? "");
  const [note, setNote] = useState(row?.note ?? "");
  const [reason, setReason] = useState("");
  const [validOverlap, setValidOverlap] = useState(false);
  const person = staff.employees.find((entry) => entry.id === staffId);
  const position = staff.positions.find((entry) => entry.id === person?.positionId);
  const defaults = person && position ? effectiveRates(person, position) : null;
  const value = parseTomanInputToRial;
  const workNumber = Number(toEnDigits(work).replace("٫", "."));
  const gross = mode === "fixed" ? value(base) : Math.round(workNumber * value(rate) / 10) * 10;
  const net = gross + benefits.reduce((total, entry) => total + value(entry.value), 0) - value(deduction);
  const valid = Number.isSafeInteger(net) && net >= 0 && (mode === "fixed" ? base !== "" : workNumber > 0 && value(rate) > 0);

  function updateMode(next: PayMode, preset?: ReturnType<typeof effectiveRates> | null) {
    setMode(next);
    if (row) return;
    const amount = preset?.[next] ?? defaults?.[next];
    const display = typeof amount === "number" ? formatTomanInput(amount) : "";
    if (next === "fixed") setBase(display);
    else setRate(display);
  }

  return <Dialog open title={row ? "اصلاح حقوق" : "ثبت حقوق"} size="lg" embedded={embedded} onClose={() => { if (!mutation.isPending) onClose(); }}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      if (!valid) return;
      const draft = { mode, base: value(base), work: mode === "fixed" ? null : workNumber, rate: mode === "fixed" ? null : value(rate),
        benefits: benefits.map((entry) => ({ title: entry.title, amount: value(entry.value) })), deduction: value(deduction), note };
      mutation.mutate(row ? { ...draft, action: "correct", id: row.id, version: row.version, reason }
        : { ...draft, action: "create", staffId, start, end, confirmOverlap: validOverlap }, {
        onSuccess: onSaved, onError: (error) => setValidOverlap(errorMessage(error).includes("هم‌پوشانی")),
      });
    }}>
      {row ? <p>{row.staffName} · {period(row)}</p> : <label className="field">کارمند
        <select className="select" required value={staffId} onChange={(event) => {
          const id = event.target.value;
          setStaff(id); setValidOverlap(false);
          const selected = staff.employees.find((entry) => entry.id === id);
          const assigned = staff.positions.find((entry) => entry.id === selected?.positionId);
          const preset = selected && assigned ? effectiveRates(selected, assigned) : null;
          updateMode(preset?.mode ?? "fixed", preset);
        }}><option value="">انتخاب کارمند</option>{staff.employees.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
      </label>}
      <label className="field">روش محاسبه<select className="select" value={mode} onChange={(event) => updateMode(event.target.value as PayMode)}>
        {Object.entries(payModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {mode === "fixed" ? <MoneyInput label="حقوق پایه (تومان)" required value={base} onChange={setBase} /> : <>
        <label className="field">{mode === "hourly" ? "ساعت کارکرد" : "روز کارکرد"}<input className="input" required inputMode="decimal" value={work} onChange={(event) => setWork(event.target.value)} /></label>
        <MoneyInput label={mode === "hourly" ? "نرخ هر ساعت (تومان)" : "نرخ هر روز (تومان)"} required value={rate} onChange={setRate} />
      </>}
      {!row ? <div className="toolbar">
        <JalaliDateInput label="شروع دوره" required value={start} onChange={(date) => { setStart(date); setValidOverlap(false); }} />
        <JalaliDateInput label="پایان دوره" required value={end} onChange={(date) => { setEnd(date); setValidOverlap(false); }} />
      </div> : null}
      <MoneyInput label="کسورات (تومان)" value={deduction} onChange={setDeduction} />
      <label className="field">توضیحات<textarea className="textarea" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label>
      {row ? <label className="field">دلیل اصلاح<input required className="input" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label> : null}
      <fieldset className="stack gap-2"><legend>مزایا</legend>
        {benefits.map((entry) => <div key={entry.key} className="repeat-row">
          <input className="input" aria-label="عنوان مزایا" placeholder="مثلاً حق غذا" required value={entry.title} onChange={(event) => setBenefits((list) => list.map((current) => current.key === entry.key ? { ...current, title: event.target.value } : current))} />
          <MoneyInput aria-label="مبلغ مزایا به تومان" value={entry.value} required onChange={(display) => setBenefits((list) => list.map((current) => current.key === entry.key ? { ...current, value: display } : current))} />
          <Button variant="ghost" onClick={() => setBenefits((list) => list.filter((current) => current.key !== entry.key))}>حذف</Button>
        </div>)}
        <div><Button variant="ghost" disabled={benefits.length >= 30} onClick={() => setBenefits((list) => [...list, { key: crypto.randomUUID(), title: "", value: "", amount: 0 }])}>افزودن مزایا</Button></div>
      </fieldset>
      <p>حقوق خالص · {valid ? money(net) : "—"}</p>
      {mutation.isError ? <p className="field-error" role="alert">{errorMessage(mutation.error)}</p> : null}
      <div className="toolbar"><Button type="submit" disabled={!valid} isLoading={mutation.isPending}>{row ? "ذخیره اصلاح" : "ثبت حقوق"}</Button><Button variant="ghost" onClick={onClose}>انصراف</Button></div>
    </form>
  </Dialog>;
}

function PaymentDialog({ row, embedded, onClose, onSaved }: SalaryProps & { row: PayrollRow }) {
  const save = usePayrollMutation();
  const [cash, setCash] = useState("");
  const [cashReference, setCashReference] = useState("");
  const [count, setCount] = useState(0);
  const [first, setFirst] = useState("");
  const [gap, setGap] = useState("30");
  const [cheques, setCheques] = useState<{ amount: string; due: string; reference: string }[]>([]);
  const [error, setError] = useState("");
  const cashValue = parseTomanInputToRial(cash);
  const chequeTotal = cheques.reduce((sum, entry) => sum + parseTomanInputToRial(entry.amount), 0);
  const balance = row.available - cashValue - chequeTotal;
  const currentDay = today();
  const validCash = Number.isSafeInteger(cashValue) && cashValue >= 0 && cashValue <= row.available;
  const validCheques = cheques.length === count && cheques.every((entry) => parseTomanInputToRial(entry.amount) > 0
    && !!parseJalali(entry.due) && entry.due >= currentDay);
  function build() {
    const date = parseJalali(first);
    const days = count <= 1 ? 0 : Number(toEnDigits(gap));
    const rest = Math.floor((row.available - cashValue) / 10);
    if (!date || first < currentDay) {
      setError("اولین سررسید را از تقویم انتخاب کنید. سررسید باید امروز یا بعد از آن باشد.");
      return;
    }
    const last = { jy: JALALI_MAX_YEAR, jm: 12, jd: daysInMonth(JALALI_MAX_YEAR, 12) };
    if (!Number.isSafeInteger(days) || (count > 1 && days <= 0) || days * (count - 1) > diffDays(date, last)) {
      setError("فاصلهٔ چک‌ها را با یک عدد صحیح مثبت به روز وارد کنید.");
      return;
    }
    if (!validCash || !count || rest < count) {
      setError("ماندهٔ قابل پرداخت برای تعداد چک‌های انتخاب‌شده کافی نیست.");
      return;
    }
    setError("");
    const each = Math.floor(rest / count);
    setCheques(Array.from({ length: count }, (_, index) => ({
      amount: formatTomanInput((index === count - 1 ? rest - each * index : each) * 10),
      due: formatJalaliIso(addDays(date, days * index)),
      reference: cheques[index]?.reference ?? "",
    })));
  }
  const columns = ["چک", "سررسید", "مبلغ (تومان)", "شماره چک (اختیاری)"];
  const updateCheque = (index: number, patch: Partial<(typeof cheques)[number]>) =>
    setCheques((entries) => entries.map((entry, i) => i === index ? { ...entry, ...patch } : entry));
  return <Dialog open size="lg" title={"پرداخت حقوق · " + row.staffName} embedded={embedded} onClose={() => { if (!save.isPending) onClose(); }}>
    <form className="salary-plan" onSubmit={(event) => {
      event.preventDefault();
      if (!validCash || !validCheques || balance < 0 || cashValue + chequeTotal <= 0) return;
      save.mutate({ action: "pay", id: row.id, version: row.version, cash: cashValue, cashReference, cheques: cheques.map((entry) => ({
        ...entry, amount: parseTomanInputToRial(entry.amount),
      })) }, { onSuccess: onSaved });
    }}>
      <section className="buy-plan">
        <h3>پرداخت نقدی امروز</h3>
        <div className="account-check-fields">
          <MoneyInput name="cash" label="مبلغ نقدی (تومان)" placeholder="۰" value={cash} onChange={setCash} />
          <label className="field">شماره پیگیری (اختیاری)<input name="cashRef" className="input" maxLength={120} value={cashReference} onChange={(event) => setCashReference(event.target.value)} /></label>
        </div>
      </section>
      <section className="buy-plan">
        <h3>چک‌ها</h3>
        <p className="hint">پس از کسر پرداخت نقدی، باقی مبلغ قابل پرداخت بین چک‌ها تقسیم می‌شود.</p>
        <div className="salary-plan-settings account-check-fields">
          <label className="field">تعداد چک<select name="count" className="select" value={count} onChange={(event) => { setCount(Number(event.target.value)); setCheques([]); setError(""); }}>
            <option value="0">بدون چک</option>{[1, 2, 3, 4, 5, 6].map((item) => <option key={item} value={item}>{toFaDigits(item)}</option>)}
          </select></label>
          <div className="salary-cheque-settings" hidden={!count}>
            <label className="field">اولین سررسید<JalaliDatePicker id="salary-first-cheque" value={first} onChange={setFirst} /></label>
            <label className="field">فاصله چک‌ها (روز)<input className="input" name="gap" inputMode="numeric" disabled={count < 2}
              value={gap} onChange={(event) => setGap(event.target.value)} /></label>
            <button className="btn" type="button" data-build-plan="" onClick={build}>تولید چک‌ها</button>
          </div>
        </div>
        <div data-cheque-table="" hidden={!cheques.length}>
          <table className="data-table account-table buy-table">
            <thead><tr>{columns.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{cheques.map((entry, index) => <tr key={index} data-salary-cheque="">
              <td data-label={columns[0]}><div>{toFaDigits(index + 1)}</div></td>
              <td data-label={columns[1]}><div><JalaliDatePicker id={"salary-cheque-due-" + index}
                label={"سررسید چک " + toFaDigits(index + 1)} value={entry.due} onChange={(due) => updateCheque(index, { due })} /></div></td>
              <td data-label={columns[2]}><div><MoneyInput id={"salary-cheque-amount-" + index} name="chequeAmount" aria-label={"مبلغ چک " + toFaDigits(index + 1)}
                required value={entry.amount} onChange={(amount) => updateCheque(index, { amount })} /></div></td>
              <td data-label={columns[3]}><div><input name="chequeRef" className="input" aria-label={"شماره چک " + toFaDigits(index + 1)}
                maxLength={120} value={entry.reference} onChange={(event) => updateCheque(index, { reference: event.target.value })} /></div></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
      <p data-balance="" aria-live="polite">قابل پرداخت {money(row.available)} · نقدی امروز {money(validCash ? cashValue : 0)} · جمع چک‌ها {money(chequeTotal)} · {balance < 0 ? "مازاد" : "مانده"} {money(Math.abs(balance))}</p>
      <p className="error" role="alert">{!validCash ? "مبلغ نقدی باید بین صفر و مبلغ قابل پرداخت باشد." : error || (save.isError ? errorMessage(save.error) : "")}</p>
      <div className="actions">
        <button type="submit" className="btn primary" disabled={!validCash || !validCheques || balance < 0 || cashValue + chequeTotal <= 0 || save.isPending}>ذخیره پرداخت</button>
        <button type="button" className="btn" data-cancel-plan="" onClick={onClose}>بازگشت</button>
      </div>
    </form>
  </Dialog>;
}

function ClearDialog({ row, paymentId, embedded, onClose, onSaved }: SalaryProps & { row: PayrollRow; paymentId: string }) {
  const save = usePayrollMutation();
  const [date, setDate] = useState(today);
  return <Dialog open title="ثبت وصول چک حقوق" embedded={embedded} onClose={() => { if (!save.isPending) onClose(); }}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      save.mutate({ action: "clear", id: row.id, version: row.version, paymentId, date }, { onSuccess: onSaved });
    }}>
      <label className="field">تاریخ وصول واقعی<JalaliDatePicker id="salary-cleared-date" value={date} onChange={setDate} required /></label>
      {save.isError ? <p className="field-error" role="alert">{errorMessage(save.error)}</p> : null}
      <div><Button type="submit" isLoading={save.isPending}>تأیید وصول</Button></div>
    </form>
  </Dialog>;
}
