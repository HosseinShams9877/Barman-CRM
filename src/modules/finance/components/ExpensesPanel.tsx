"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, DataTable, Dialog, MoneyInput } from "@components/ui";
import { JalaliDateInput } from "@components/shared";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { LoadingState, ErrorState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { useUrlHash } from "@core/utils/useUrlHash";
import { instantToJalaliIso } from "@core/calendar";
import { parseTomanInputToRial, toFaDigits } from "@core/formatting";
import { invoiceAmount } from "@modules/orders/lib/invoiceDisplay";
import {
  expenseCategories, expenseMethods, pettyFunds, receiptTypes, type ExpenseRow, type PettyRow, type PettyChargeInput,
} from "../schemas/expenses.schema";
import { PayrollPanel } from "./PayrollPanel";

const tabs = [["payroll", "حقوق"], ["petty", "تنخواه"], ["other", "سایر هزینه‌ها"]] as const;
const money = (amount: number) => invoiceAmount(amount) + " تومان";
const errorText = (error: unknown) => error instanceof Error ? error.message : "عملیات انجام نشد.";

export function ExpensesPanel() {
  const me = useMeQuery();
  const hash = useUrlHash();
  const tab = hash === "#other" ? "other" : hash === "#petty" ? "petty" : "payroll";
  const [create, setCreate] = useState<"other" | "payroll" | null>(null);
  const allowed = me.data?.permissions.includes("money.view") && me.data.permissions.includes("finance.view");
  const canEdit = me.data?.permissions.includes("finance.edit") ?? false;
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!allowed) return <ErrorState message="دسترسی به هزینه‌ها را ندارید." />;

  return <div className="accounting-page expenses-page">
    <header className="page-head"><h1>هزینه‌ها</h1>
      {tab !== "petty" && canEdit && <button className="btn primary" type="button" data-create
        onClick={() => setCreate(tab)}>{"\uFF0B "}{tab === "other" ? "ثبت هزینه" : "ثبت حقوق"}</button>}
    </header>
    <div className="account-tabs" role="group" aria-label="انواع هزینه">
      {tabs.map(([key, label]) => <button key={key} type="button" className="btn" data-tier={key} aria-pressed={tab === key}
        onClick={() => { setCreate(null); window.history.replaceState(null, "", "#" + key); }}>{label}</button>)}
    </div>
    {tab === "payroll" ? <PayrollPanel canEdit={canEdit} createRequested={create === "payroll"} onCreateClose={() => setCreate(null)} />
      : tab === "petty" ? <PettyPanel canEdit={canEdit} /> : <OtherExpenses create={create === "other"} close={() => setCreate(null)} />}
  </div>;
}

function OtherExpenses({ create, close }: { create: boolean; close: () => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ExpenseRow | null>(null);
  const reversed = from && to && from > to;
  const params = new URLSearchParams({ page: String(page), q: search });
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (category) params.set("category", category);
  const query = useQuery({ queryKey: queryKeys.finance.expenses(params.toString()), enabled: !reversed,
    queryFn: () => apiFetch<{ items: ExpenseRow[]; sum: number; count: number; pageSize: number }>("/api/finance/expenses?" + params),
  });
  const pages = query.data ? Math.max(1, Math.ceil(query.data.count / query.data.pageSize)) : 1;
  function clear() { setFrom(""); setTo(""); setCategory(""); setSearch(""); setPage(1); }

  return <section id="other-expenses" aria-label="سایر هزینه‌ها">
    <div className="other-filters account-tools">
      <label className="field">از تاریخ<JalaliDatePicker id="other-from" label="از تاریخ" value={from} onChange={(value) => { setFrom(value); setPage(1); }} /></label>
      <label className="field">تا تاریخ<JalaliDatePicker id="other-to" label="تا تاریخ" value={to} onChange={(value) => { setTo(value); setPage(1); }} /></label>
      <label className="field">دستهٔ هزینه<select id="other-category" className="select" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
        <option value="">همه دسته‌ها</option>{expenseCategories.map((key) => <option key={key}>{key}</option>)}</select></label>
      <label className="field">جست‌وجوی عنوان<input id="other-search" className="input" type="search" maxLength={140} placeholder="جست‌وجوی عنوان هزینه"
        value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <button type="button" className="btn subtle" data-clear-other onClick={clear}>پاک کردن فیلترها</button>
      <p className="error" id="other-date-error" role="alert" hidden={!reversed}>{reversed ? "تاریخ پایان قبل از تاریخ شروع است." : ""}</p>
    </div>
    <div id="other-result" aria-live="polite">
    {reversed ? null : query.isLoading
      ? <LoadingState label="بارگذاری هزینه‌ها…" /> : query.isError
        ? <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />
        : <>
          <p className="petty-total other-total">جمع هزینه‌های منطبق با فیلتر · {money(query.data?.sum ?? 0)}</p>
          <DataTable className="data-table account-table" caption="سایر هزینه‌ها" rows={query.data?.items ?? []} rowKey={(row) => row.id} empty={<>هزینه‌ای با این فیلترها پیدا نشد. <button className="btn" type="button" data-clear-other onClick={clear}>پاک کردن فیلترها</button></>} columns={[
            { key: "date", header: "تاریخ هزینه", render: (row) => toFaDigits(row.date) },
            { key: "title", header: "عنوان هزینه", render: (row) => row.title },
            { key: "category", header: "دسته", render: (row) => row.category },
            { key: "amount", header: "مبلغ (تومان)", render: (row) => invoiceAmount(row.amount) },
            { key: "method", header: "روش پرداخت", render: (row) => expenseMethods[row.method] },
            { key: "action", header: "جزئیات", render: (row) => <button type="button" className="btn" data-other-detail={row.id} onClick={() => setSelected(row)}>جزئیات</button> },
          ]} />
          {pages > 1 ? <div className="toolbar">
            <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</Button>
            <span>{toFaDigits(page)} از {toFaDigits(pages)}</span>
            <Button variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>بعدی</Button>
          </div> : null}
        </>}
    </div>
    {create ? <ExpenseDialog onClose={close} /> : null}
    {selected ? <Dialog open title={selected.title + " · " + money(selected.amount)} onClose={() => setSelected(null)}>
      <div className="stack gap-4">
        <p>تاریخ هزینه · {toFaDigits(selected.date)}</p><p>دسته · {selected.category}</p>
        <p>روش پرداخت · {expenseMethods[selected.method]}</p><p>شمارهٔ پیگیری · {selected.reference || "—"}</p>
        {selected.note ? <p>{selected.note}</p> : null}
        {selected.receiptName ? <div><a className="btn" target="_blank" rel="noopener noreferrer" href={`/api/finance/expenses/${encodeURIComponent(selected.id)}/receipt`}>مشاهده رسید</a></div> : null}
      </div>
    </Dialog> : null}
  </section>;
}

function ExpenseDialog({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => instantToJalaliIso(Date.now()));
  const [receipt, setReceipt] = useState<File | null>(null);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (body: FormData) => apiFetch("/api/finance/expenses", { method: "POST", body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.finance.all });
      void client.invalidateQueries({ queryKey: queryKeys.txns.all });
      onClose();
    },
  });
  return <Dialog open title="ثبت هزینه" size="lg" onClose={() => { if (!save.isPending) onClose(); }}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      const body = new FormData(event.currentTarget);
      body.set("date", date); body.set("amount", String(parseTomanInputToRial(amount)));
      if (receipt) body.set("receipt", receipt);
      save.mutate(body);
    }}>
      <label className="field">عنوان هزینه<input className="input" name="title" required maxLength={140} /></label>
      <label className="field">دستهٔ هزینه<select name="category" className="select" required><option value="">انتخاب دسته</option>{expenseCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
      <JalaliDateInput label="تاریخ هزینه" value={date} onChange={setDate} required />
      <MoneyInput label="مبلغ (تومان)" required value={amount} onChange={setAmount} />
      <label className="field">روش پرداخت<select className="select" name="method" required><option value="">انتخاب روش</option>{Object.entries(expenseMethods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="field">شمارهٔ پیگیری (اختیاری)<input className="input" name="reference" maxLength={120} /></label>
      <label className="field">پیوست رسید (اختیاری)<input key={receipt === null ? "empty" : "selected"} type="file" accept={receiptTypes.join(",")}
        onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} /></label>
      <p className="field-hint">PDF یا تصویر، حداکثر ۱ مگابایت {receipt ? "· " + receipt.name : ""}</p>
      {receipt ? <div><Button variant="ghost" onClick={() => setReceipt(null)}>حذف رسید</Button></div> : null}
      <label className="field">توضیحات (اختیاری)<textarea className="textarea" name="note" maxLength={1000} /></label>
      {save.isError ? <p className="field-error" role="alert">{errorText(save.error)}</p> : null}
      <div className="toolbar"><Button type="submit" isLoading={save.isPending}>ثبت هزینه</Button><Button variant="ghost" onClick={onClose}>انصراف</Button></div>
    </form>
  </Dialog>;
}

type Fund = keyof typeof pettyFunds;
const keys = Object.keys(pettyFunds) as Fund[];
function PettyPanel({ canEdit }: { canEdit: boolean }) {
  const [fund, setFund] = useState<Fund>("office");
  const [charging, setCharging] = useState<Fund | null>(null);
  const [details, setDetails] = useState<PettyRow | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const query = useQuery({ queryKey: queryKeys.finance.pettyCash(), queryFn: () => apiFetch<{ items: PettyRow[] }>("/api/finance/petty-cash") });
  const all = query.data?.items ?? [];
  const last = (key: Fund) => all.find((row) => row.fund === key);
  const previousDate = (row: PettyRow) => all.find((entry) => entry.id === row.previousId)?.date;
  const filtered = all.filter((row) => row.expense > 0 && (!from || row.date >= from) && (!to || row.date <= to));
  const visible = filtered.filter((row) => row.fund === fund);
  const sum = (rows: PettyRow[]) => money(rows.reduce((total, row) => total + row.expense, 0));
  if (query.isLoading) return <LoadingState label="بارگذاری تنخواه‌ها…" />;
  if (query.isError) return <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />;
  const reversed = from && to && from > to;
  return <section id="petty-cash">
    <Card className="petty-panel"><h2>تنخواه‌ها</h2>
      <div id="petty-funds"><DataTable className="data-table account-table" caption="تنخواه‌ها" rows={keys} rowKey={(key) => key} columns={[
        { key: "name", header: "نام تنخواه", render: (key) => pettyFunds[key].name },
        { key: "manager", header: "مسئول", render: (key) => pettyFunds[key].manager },
        { key: "balance", header: "مانده بعد از آخرین شارژ", render: (key) => last(key) ? money(last(key)!.balance) : "—" },
        { key: "date", header: "آخرین شارژ", render: (key) => last(key) ? toFaDigits(last(key)!.date) : "—" },
        ...(canEdit ? [{ key: "actions", header: "عملیات", render: (key: Fund) => <button type="button" className="btn primary" data-charge={key} onClick={() => setCharging(key)}>شارژ تنخواه</button> }] : []),
      ]} /></div>
    </Card>
    <Card className="petty-panel"><h2>هزینه‌های تنخواه</h2>
      <div className="account-tools petty-filters"><label className="field">از تاریخ<JalaliDatePicker id="petty-from" label="از تاریخ" value={from} onChange={setFrom} /></label>
        <label className="field">تا تاریخ<JalaliDatePicker id="petty-to" label="تا تاریخ" value={to} onChange={setTo} /></label>
        <button type="button" className="btn subtle" data-reset-expenses="petty" onClick={() => { setFrom(""); setTo(""); }}>پاک کردن فیلترها</button>
        <strong id="petty-total" className="petty-total" aria-live="polite">{!reversed && "جمع هزینهٔ هر دو تنخواه " + sum(filtered)}</strong>
      </div>
      <div className="account-tabs" id="petty-tabs" role="group" aria-label="تنخواه‌ها">{keys.map((key) => <button type="button" key={key} className="btn" data-petty-fund={key} aria-pressed={key === fund} onClick={() => setFund(key)}>{pettyFunds[key].name}</button>)}</div>
      <div id="petty-report" aria-live="polite">
      {reversed ? <p className="error" role="alert">تاریخ پایان فیلتر قبل از شروع است.</p> : <>
        <strong className="petty-total">جمع هزینهٔ {pettyFunds[fund].name} {sum(visible)}</strong>
        <DataTable className="data-table account-table" caption="هزینه‌های تنخواه" rows={visible} rowKey={(row) => row.id} empty="در این بازه هزینه‌ای برای این تنخواه ثبت نشده است." columns={[
          { key: "date", header: "تاریخ ثبت", render: (row) => toFaDigits(row.date) },
          { key: "period", header: "بازهٔ مصرف", render: (row) => toFaDigits(previousDate(row) ?? "—") + " تا " + toFaDigits(row.date) },
          { key: "expense", header: "مبلغ هزینه", render: (row) => money(row.expense) },
          { key: "action", header: "جزئیات", render: (row) => <button type="button" className="btn" data-petty-detail={row.id} onClick={() => setDetails(row)}>جزئیات</button> },
        ]} />
      </>}
      </div>
    </Card>
    {charging ? <PettyCharge fund={charging} previous={last(charging)} onClose={() => setCharging(null)} /> : null}
    {details ? <Dialog open title={"هزینهٔ " + pettyFunds[details.fund].name} onClose={() => setDetails(null)}><dl className="stack gap-2">
      {[["مانده ابتدای دوره", details.previousBalance], ["هزینه‌های این دوره", details.expense], ["مانده پیش از شارژ", details.actual],
        ["شارژ جدید", details.topup], ["مانده نهایی", details.balance]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}
    </dl></Dialog> : null}
  </section>;
}

function PettyCharge({ fund, previous, onClose }: { fund: Fund; previous?: PettyRow; onClose: () => void }) {
  const client = useQueryClient();
  const [actual, setActual] = useState("");
  const [topup, setTopup] = useState("");
  const actualValue = previous ? parseTomanInputToRial(actual) : 0;
  const topupValue = parseTomanInputToRial(topup);
  const expense = (previous?.balance ?? 0) - actualValue;
  const save = useMutation({
    mutationFn: (input: PettyChargeInput) => apiFetch("/api/finance/petty-cash", { method: "POST", json: input }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: queryKeys.finance.all }); void client.invalidateQueries({ queryKey: queryKeys.txns.all }); onClose(); },
    onError: () => void client.invalidateQueries({ queryKey: queryKeys.finance.pettyCash() }),
  });
  return <Dialog open title={"شارژ " + pettyFunds[fund].name} onClose={() => { if (!save.isPending) onClose(); }}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      save.mutate({ fund, previousId: previous?.id ?? null, actual: actualValue, topup: topupValue });
    }}>
      <p>{previous ? "مانده بعد از شارژ قبلی · " + money(previous.balance) : "شارژ اول"}</p>
      {previous ? <MoneyInput label="موجودی واقعی قبل از شارژ (تومان)" required value={actual} onChange={setActual} /> : null}
      <MoneyInput label="مبلغ شارژ جدید (تومان)" required value={topup} onChange={setTopup} />
      <p>هزینه‌ای که ثبت می‌شود · {expense < 0 ? "—" : money(expense)}</p><p>مانده بعد از شارژ · {money(actualValue + topupValue)}</p>
      {expense < 0 || save.isError ? <p className="field-error" role="alert">{expense < 0 ? "موجودی واقعی از ماندهٔ ثبت‌شده بیشتر است." : errorText(save.error)}</p> : null}
      <div className="toolbar"><Button type="submit" disabled={expense < 0 || topupValue <= 0} isLoading={save.isPending}>ثبت شارژ</Button><Button variant="ghost" onClick={onClose}>انصراف</Button></div>
    </form>
  </Dialog>;
}
