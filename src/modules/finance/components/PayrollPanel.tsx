"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, DataTable, Dialog, MoneyInput } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { JalaliDateInput } from "@components/shared";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { addDays, formatJalaliIso, instantToJalaliIso, parseJalali } from "@core/calendar";
import { formatToman, formatTomanInput, parseTomanInputToRial, toEnDigits, toFaDigits } from "@core/formatting";
import { useStaff } from "@modules/admin/hooks/useStaff";
import { effectiveRates, payModes, type PayMode, type StaffDirectory } from "@modules/admin/schemas/staff.schema";
import type { PayrollCommand } from "../schemas/payroll.schema";
import type { PayrollRow } from "../types/payroll.types";

type View = { kind: "create" } | { kind: "details" | "correct" | "pay" | "clear"; id: string; paymentId?: string };
const today = () => instantToJalaliIso(Date.now());
function money(amount: number) { return formatToman(amount) + " تومان"; }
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

export function PayrollPanel({ canEdit }: { canEdit: boolean }) {
  const query = useQuery({ queryKey: queryKeys.finance.payroll(), queryFn: () => apiFetch<{ items: PayrollRow[] }>("/api/finance/payroll") });
  const staff = useStaff(canEdit);
  const [view, setView] = useState<View | null>(null);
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
  const showDetails = (record: PayrollRow) => setView({ kind: "details", id: record.id });
  return (
    <section className="stack gap-4" aria-label="حقوق">
      <div className="toolbar">
        <div className="toolbar" role="group" aria-label="وضعیت حقوق">
          <Button variant={!settled ? "primary" : "ghost"} aria-pressed={!settled} onClick={() => setSettled(false)}>در انتظار پرداخت</Button>
          <Button variant={settled ? "primary" : "ghost"} aria-pressed={settled} onClick={() => setSettled(true)}>تسویه‌شده</Button>
        </div>
        {canEdit ? <Button onClick={() => setView({ kind: "create" })}>ثبت حقوق</Button> : null}
      </div>
      <Card><div className="toolbar panel-filter-bar">
        <JalaliDateInput label="از تاریخ" value={from} onChange={setFrom} />
        <JalaliDateInput label="تا تاریخ" value={to} onChange={setTo} />
        <input className="input" type="search" aria-label="جست‌وجوی نام پرسنل" placeholder="جست‌وجوی نام پرسنل" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); setSearch(""); }}>پاک کردن فیلترها</Button>
      </div>{reversed ? <p className="field-error" role="alert">تاریخ پایان فیلتر قبل از شروع است.</p> : null}</Card>
      {query.isLoading ? <LoadingState label="بارگذاری حقوق…" /> : query.isError
        ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        : !reversed ? <>
          <Card className="panel-stats">{["جمع حقوق خالص", "پرداخت‌شده", "مانده"].map((label, index) => <div key={label}><b>{money(totals[index]!)}</b><span>{label}</span></div>)}</Card>
          <DataTable caption="فهرست حقوق" rows={rows} rowKey={(record) => record.id} empty="ردیف حقوقی برای این فیلتر ثبت نشده است." columns={[
            { key: "name", header: "نام پرسنل", render: (record) => record.staffName },
            { key: "period", header: "دورهٔ حقوق", render: period },
            { key: "net", header: "حقوق خالص (تومان)", render: (record) => formatToman(record.net) },
            { key: "paid", header: "پرداخت‌شده", render: (record) => formatToman(record.paid) },
            { key: "remaining", header: "مانده", render: (record) => formatToman(record.remaining) },
            { key: "status", header: "وضعیت", render: (record) => record.remaining <= 0 ? "تسویه‌شده" : record.paid > 0 ? "پرداخت بخشی" : "در انتظار پرداخت" },
            { key: "actions", header: "جزئیات", render: (record) => <Button variant="ghost" size="sm" onClick={() => showDetails(record)}>جزئیات</Button> },
          ]} />
        </> : null}
      {view?.kind === "create" || view?.kind === "correct" ? (
        staff.data ? <SalaryDialog key={view.kind} staff={staff.data} row={row} onClose={() => row ? showDetails(row) : setView(null)} onSaved={showDetails} />
          : <Dialog open title="ثبت حقوق" onClose={() => setView(null)}>{staff.isError ? <ErrorState message={errorMessage(staff.error)} onRetry={() => void staff.refetch()} /> : <LoadingState label="بارگذاری کارکنان…" />}</Dialog>
      ) : null}
      {row && view?.kind === "details" ? <Dialog open size="lg" title={row.staffName + " · " + period(row)} onClose={() => setView(null)}>
        <div className="stack gap-4">
          <p>حقوق خالص {money(row.net)} · پرداخت‌شده {money(row.paid)} · مانده {money(row.remaining)}</p>
          {row.available < row.remaining ? <p>چک در انتظار وصول {money(row.remaining - row.available)} · قابل پرداخت {money(row.available)}</p> : null}
          <details><summary>ریز محاسبه حقوق</summary>
            <p>{payModes[row.mode]} · حقوق پایه {money(row.base)} · کسورات {money(row.deduction)}</p>
            {row.mode !== "fixed" ? <p>کارکرد {toFaDigits(row.work ?? 0)} · نرخ واحد {money(row.rate ?? 0)}</p> : null}
            <ul>{row.benefits.map((benefit, index) => <li key={index}>{benefit.title} · {money(benefit.amount)}</li>)}</ul>
          </details>
          {row.note ? <p>{row.note}</p> : null}
          <h3 className="h3">سوابق پرداخت</h3>
          <DataTable rows={row.payments} rowKey={(entry) => entry.id} caption="سوابق پرداخت" empty="پرداختی برای این دوره ثبت نشده است." columns={[
            { key: "date", header: "تاریخ ثبت", render: (entry) => toFaDigits(entry.date) },
            { key: "method", header: "روش", render: (entry) => entry.method === "cheque" ? "چک" : "نقد" },
            { key: "amount", header: "مبلغ (تومان)", render: (entry) => formatToman(entry.amount) },
            { key: "reference", header: "شمارهٔ پیگیری", render: (entry) => entry.reference || "—" },
            { key: "due", header: "سررسید", render: (entry) => entry.due ? toFaDigits(entry.due) : "—" },
            { key: "state", header: "وضعیت", render: (entry) => entry.method !== "cheque" ? "پرداخت‌شده" : entry.clearedOn ? "وصول‌شده · " + toFaDigits(entry.clearedOn) :
              canEdit ? <Button variant="ghost" size="sm" onClick={() => setView({ kind: "clear", id: row.id, paymentId: entry.id })}>ثبت وصول چک</Button> : "در انتظار وصول" },
          ]} />
          {row.corrections.length ? <><h3 className="h3">سوابق اصلاح</h3><DataTable rows={row.corrections} rowKey={(entry) => entry.id} caption="سوابق اصلاح" columns={[
            { key: "date", header: "تاریخ", render: (entry) => toFaDigits(instantToJalaliIso(entry.at)) },
            { key: "reason", header: "دلیل", render: (entry) => entry.reason },
            { key: "before", header: "حقوق قبلی", render: (entry) => money(entry.before) },
            { key: "after", header: "حقوق اصلاح‌شده", render: (entry) => money(entry.after) },
          ]} /></> : null}
          {canEdit ? <div className="toolbar">
            {row.available > 0 ? <Button onClick={() => setView({ kind: "pay", id: row.id })}>ثبت پرداخت</Button> : null}
            <Button variant="ghost" onClick={() => setView({ kind: "correct", id: row.id })}>اصلاح حقوق</Button>
          </div> : null}
        </div>
      </Dialog> : null}
      {row && view?.kind === "pay" ? <PaymentDialog row={row} onClose={() => showDetails(row)} onSaved={showDetails} /> : null}
      {row && view?.kind === "clear" && view.paymentId ? <ClearDialog row={row} paymentId={view.paymentId} onClose={() => showDetails(row)} onSaved={showDetails} /> : null}
    </section>
  );
}

type SalaryProps = { row?: PayrollRow; onClose: () => void; onSaved: (row: PayrollRow) => void };

function SalaryDialog({ staff, row, onClose, onSaved }: SalaryProps & { staff: StaffDirectory }) {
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

  return <Dialog open title={row ? "اصلاح حقوق" : "ثبت حقوق"} size="lg" onClose={() => { if (!mutation.isPending) onClose(); }}>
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

function PaymentDialog({ row, onClose, onSaved }: SalaryProps & { row: PayrollRow }) {
  const save = usePayrollMutation();
  const [cash, setCash] = useState("");
  const [cashReference, setCashReference] = useState("");
  const [count, setCount] = useState(0);
  const [first, setFirst] = useState("");
  const [gap, setGap] = useState("30");
  const [cheques, setCheques] = useState<{ amount: string; due: string; reference: string }[]>([]);
  const [error, setError] = useState("");
  const cashValue = parseTomanInputToRial(cash);
  const total = cheques.reduce((sum, entry) => sum + parseTomanInputToRial(entry.amount), cashValue);
  function build() {
    const date = parseJalali(first);
    const days = count <= 1 ? 0 : Number(toEnDigits(gap));
    const rest = (row.available - cashValue) / 10;
    if (!date || first < today() || !Number.isInteger(days) || days < (count > 1 ? 1 : 0) || days > 3650 || rest < count) {
      setError("سررسید، فاصله و ماندهٔ قابل پرداخت را بررسی کنید.");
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
  return <Dialog open size="lg" title={"پرداخت حقوق · " + row.staffName} onClose={() => { if (!save.isPending) onClose(); }}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      save.mutate({ action: "pay", id: row.id, version: row.version, cash: cashValue, cashReference, cheques: cheques.map((entry) => ({
        ...entry, amount: parseTomanInputToRial(entry.amount),
      })) }, { onSuccess: onSaved });
    }}>
      <h3 className="h3">پرداخت نقدی امروز</h3>
      <MoneyInput label="مبلغ نقدی (تومان)" value={cash} onChange={setCash} />
      <label className="field">شماره پیگیری (اختیاری)<input className="input" maxLength={120} value={cashReference} onChange={(event) => setCashReference(event.target.value)} /></label>
      <h3 className="h3">چک‌ها</h3>
      <label className="field">تعداد چک<select className="select" value={count} onChange={(event) => { setCount(Number(event.target.value)); setCheques([]); }}>
        <option value="0">بدون چک</option>{[1,2,3,4,5,6].map((item) => <option key={item} value={item}>{toFaDigits(item)}</option>)}
      </select></label>
      {count > 0 ? <>
        <div className="toolbar"><JalaliDateInput label="اولین سررسید" value={first} onChange={setFirst} />
          {count > 1 ? <label className="field">فاصله چک‌ها (روز)<input className="input" inputMode="numeric" value={gap} onChange={(event) => setGap(event.target.value)} /></label> : null}
          <Button variant="ghost" onClick={build}>تولید چک‌ها</Button>
        </div>
        {cheques.map((entry, index) => <div key={index} className="repeat-row">
          <JalaliDateInput label={"سررسید چک " + toFaDigits(index + 1)} required value={entry.due} onChange={(due) => setCheques((list) => list.map((item, i) => i === index ? { ...item, due } : item))} />
          <MoneyInput label="مبلغ چک (تومان)" required value={entry.amount} onChange={(amount) => setCheques((list) => list.map((item, i) => i === index ? { ...item, amount } : item))} />
          <label className="field">شماره چک (اختیاری)<input className="input" maxLength={120} value={entry.reference} onChange={(event) => setCheques((list) => list.map((item, i) => i === index ? { ...item, reference: event.target.value } : item))} /></label>
        </div>)}
      </> : null}
      <p>قابل پرداخت {money(row.available)} · جمع پرداخت {money(total)} · مانده {money(row.available - total)}</p>
      {error || save.isError ? <p className="field-error" role="alert">{error || errorMessage(save.error)}</p> : null}
      <div className="toolbar"><Button type="submit" disabled={total <= 0 || total > row.available || cheques.length !== count} isLoading={save.isPending}>ذخیره پرداخت</Button><Button variant="ghost" onClick={onClose}>بازگشت</Button></div>
    </form>
  </Dialog>;
}

function ClearDialog({ row, paymentId, onClose, onSaved }: SalaryProps & { row: PayrollRow; paymentId: string }) {
  const save = usePayrollMutation();
  const [date, setDate] = useState(today);
  return <Dialog open title="ثبت وصول چک" onClose={() => { if (!save.isPending) onClose(); }}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      save.mutate({ action: "clear", id: row.id, version: row.version, paymentId, date }, { onSuccess: onSaved });
    }}>
      <JalaliDateInput label="تاریخ وصول" value={date} onChange={setDate} required />
      {save.isError ? <p className="field-error" role="alert">{errorMessage(save.error)}</p> : null}
      <div><Button type="submit" isLoading={save.isPending}>ثبت وصول چک</Button></div>
    </form>
  </Dialog>;
}
