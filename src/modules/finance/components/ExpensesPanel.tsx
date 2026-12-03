"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, DataTable, Dialog, MoneyInput } from "@components/ui";
import { PageHeader } from "@components/shared/PageHeader";
import { JalaliDateInput } from "@components/shared";
import { LoadingState, ErrorState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { useUrlHash } from "@core/utils/useUrlHash";
import { instantToJalaliIso } from "@core/calendar";
import { formatToman, parseTomanInputToRial, toFaDigits } from "@core/formatting";
import {
  expenseCategories, expenseMethods, pettyFunds, receiptTypes, type ExpenseRow, type PettyRow, type PettyChargeInput,
} from "../schemas/expenses.schema";
import { PayrollPanel } from "./PayrollPanel";

const tabs = [["payroll", "حقوق"], ["petty", "تنخواه"], ["other", "سایر هزینه‌ها"]] as const;
const money = (amount: number) => formatToman(amount) + " تومان";
const errorText = (error: unknown) => error instanceof Error ? error.message : "عملیات انجام نشد.";

export function ExpensesPanel() {
  const me = useMeQuery();
  const hash = useUrlHash();
  const tab = hash === "#other" ? "other" : hash === "#petty" ? "petty" : "payroll";
  const allowed = me.data?.permissions.includes("money.view") && me.data.permissions.includes("finance.view");
  const canEdit = me.data?.permissions.includes("finance.edit") ?? false;
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!allowed) return <ErrorState message="دسترسی به هزینه‌ها را ندارید." />;

  return <>
    <PageHeader title="هزینه‌ها" icon="coins" />
    <nav className="toolbar panel-filter-bar" aria-label="انواع هزینه">
      {tabs.map(([key, label]) => <Link key={key} href={`#${key}`} className={tab === key ? "btn btn-primary" : "btn"}
        aria-current={tab === key ? "page" : undefined}>{label}</Link>)}
    </nav>
    {tab === "payroll" ? <PayrollPanel canEdit={canEdit} /> : tab === "petty" ? <PettyPanel canEdit={canEdit} /> : <OtherExpenses canEdit={canEdit} />}
  </>;
}

function OtherExpenses({ canEdit }: { canEdit: boolean }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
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

  return <section className="stack gap-4" aria-label="سایر هزینه‌ها">
    <div className="toolbar">
      <JalaliDateInput label="از تاریخ" value={from} onChange={(value) => { setFrom(value); setPage(1); }} />
      <JalaliDateInput label="تا تاریخ" value={to} onChange={(value) => { setTo(value); setPage(1); }} />
      <label className="field">دستهٔ هزینه<select className="select" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
        <option value="">همه دسته‌ها</option>{expenseCategories.map((key) => <option key={key}>{key}</option>)}</select></label>
      <label className="field">جست‌وجوی عنوان<input className="input" type="search" maxLength={140} placeholder="جست‌وجوی عنوان هزینه"
        value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <Button variant="ghost" onClick={clear}>پاک کردن فیلترها</Button>
      {canEdit ? <Button onClick={() => setOpen(true)}>ثبت هزینه</Button> : null}
    </div>
    {reversed ? <p className="field-error" role="alert">تاریخ پایان قبل از تاریخ شروع است.</p> : query.isLoading
      ? <LoadingState label="بارگذاری هزینه‌ها…" /> : query.isError
        ? <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />
        : <Card className="stack gap-4">
          <p>جمع هزینه‌های منطبق با فیلتر · <b>{money(query.data?.sum ?? 0)}</b></p>
          <DataTable caption="سایر هزینه‌ها" rows={query.data?.items ?? []} rowKey={(row) => row.id} empty="هزینه‌ای با این فیلترها پیدا نشد." columns={[
            { key: "date", header: "تاریخ هزینه", render: (row) => toFaDigits(row.date) },
            { key: "title", header: "عنوان هزینه", render: (row) => row.title },
            { key: "category", header: "دسته", render: (row) => row.category },
            { key: "amount", header: "مبلغ (تومان)", render: (row) => formatToman(row.amount) },
            { key: "method", header: "روش پرداخت", render: (row) => expenseMethods[row.method] },
            { key: "action", header: "جزئیات", render: (row) => <Button size="sm" variant="ghost" onClick={() => setSelected(row)}>جزئیات</Button> },
          ]} />
          {pages > 1 ? <div className="toolbar">
            <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</Button>
            <span>{toFaDigits(page)} از {toFaDigits(pages)}</span>
            <Button variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>بعدی</Button>
          </div> : null}
        </Card>}
    {open ? <ExpenseDialog onClose={() => setOpen(false)} /> : null}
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
  return <div className="stack gap-4">
    <Card><h2 className="h3">تنخواه‌ها</h2>
      <DataTable caption="تنخواه‌ها" rows={keys} rowKey={(key) => key} columns={[
        { key: "name", header: "نام تنخواه", render: (key) => pettyFunds[key].name },
        { key: "manager", header: "مسئول", render: (key) => pettyFunds[key].manager },
        { key: "balance", header: "مانده بعد از آخرین شارژ", render: (key) => last(key) ? money(last(key)!.balance) : "—" },
        { key: "date", header: "آخرین شارژ", render: (key) => last(key) ? toFaDigits(last(key)!.date) : "—" },
        ...(canEdit ? [{ key: "actions", header: "عملیات", render: (key: Fund) => <Button size="sm" onClick={() => setCharging(key)}>شارژ تنخواه</Button> }] : []),
      ]} />
    </Card>
    <Card className="stack gap-4"><h2 className="h3">هزینه‌های تنخواه</h2>
      <div className="toolbar"><JalaliDateInput label="از تاریخ" value={from} onChange={setFrom} /><JalaliDateInput label="تا تاریخ" value={to} onChange={setTo} />
        <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); }}>پاک کردن فیلترها</Button></div>
      <div className="toolbar" role="group" aria-label="تنخواه‌ها">{keys.map((key) => <Button key={key} variant={key === fund ? "primary" : "ghost"} aria-pressed={key === fund} onClick={() => setFund(key)}>{pettyFunds[key].name}</Button>)}</div>
      {from && to && from > to ? <p className="field-error" role="alert">تاریخ پایان فیلتر قبل از شروع است.</p> : <>
        <p>جمع هزینهٔ هر دو تنخواه · {sum(filtered)}</p><p>جمع هزینهٔ {pettyFunds[fund].name} · {sum(visible)}</p>
        <DataTable caption="هزینه‌های تنخواه" rows={visible} rowKey={(row) => row.id} empty="در این بازه هزینه‌ای برای این تنخواه ثبت نشده است." columns={[
          { key: "date", header: "تاریخ ثبت", render: (row) => toFaDigits(row.date) },
          { key: "period", header: "بازهٔ مصرف", render: (row) => toFaDigits(previousDate(row) ?? "—") + " تا " + toFaDigits(row.date) },
          { key: "expense", header: "مبلغ هزینه", render: (row) => money(row.expense) },
          { key: "action", header: "جزئیات", render: (row) => <Button size="sm" variant="ghost" onClick={() => setDetails(row)}>جزئیات</Button> },
        ]} />
      </>}
    </Card>
    {charging ? <PettyCharge fund={charging} previous={last(charging)} onClose={() => setCharging(null)} /> : null}
    {details ? <Dialog open title={"هزینهٔ " + pettyFunds[details.fund].name} onClose={() => setDetails(null)}><dl className="stack gap-2">
      {[["مانده ابتدای دوره", details.previousBalance], ["هزینه‌های این دوره", details.expense], ["مانده پیش از شارژ", details.actual],
        ["شارژ جدید", details.topup], ["مانده نهایی", details.balance]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}
    </dl></Dialog> : null}
  </div>;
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
