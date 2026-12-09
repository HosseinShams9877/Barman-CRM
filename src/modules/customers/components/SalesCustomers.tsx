"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { LoadingState } from "@components/feedback";
import { apiFetch } from "@core/api";
import { ApiError } from "@core/errors";
import { formatPhoneFa, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import { InvoiceDetail } from "@modules/orders/components/InvoiceDetail";
import { invoiceAmount, invoiceDate } from "@modules/orders/lib/invoiceDisplay";
import { getStageByStep } from "@modules/orders/constants";
import { salesCustomerCreate, salesCustomerSave, type SalesCustomerSave } from "../schemas/sales-customer.schema";
import type { listSalesCustomers, readSalesCustomer } from "../services/sales-customer.service";
import { AccountList } from "./AccountList";
import "@/styles/globalCss/customers.css";

const path = "/api/customers/panel";
const tabs = {
  info: ["اطلاعات مشتری", "", "", ""],
  quotes: ["پیش‌فاکتورها", "تاریخ صدور", "مرحلهٔ فعلی", "این مشتری پیش‌فاکتور باز ندارد."],
  active: ["سفارش‌های قطعیِ در جریان", "تاریخ تأیید", "مرحلهٔ فعلی", "این مشتری سفارش قطعیِ در جریان ندارد."],
  closed: ["سفارش‌های بسته‌شده", "تاریخ بسته‌شدن", "وضعیت نهایی", "این مشتری سفارش بسته‌شده ندارد."],
} as const;
type Tab = keyof typeof tabs;
type Customer = Awaited<ReturnType<typeof readSalesCustomer>>;
type Row = Awaited<ReturnType<typeof listSalesCustomers>>[number];

const kindLabel = (kind: string) => kind === "person" ? "حقیقی" : kind === "company" ? "حقوقی" : "—";
const accountName = (name: string, phone?: string) => name || (phone ? `شماره ${toFaDigits(phone)}` : "—");
const code = (value: string) => <bdi>{toFaDigits(value || "—")}</bdi>;

function customerHref(search: string, customer?: string, tab?: Tab, order?: string) {
  const query = new URLSearchParams();
  if (search) query.set("q", search);
  if (customer) query.set("customer", customer);
  if (tab) query.set("tab", tab);
  if (order) query.set("order", order);
  return "/customers" + (query.size ? "?" + query : "");
}

function CustomerTable({ columns, rows }: { columns: readonly string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  return <table className="data-table invoice-table customer-table">
    <thead><tr>{columns.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) =>
      <td key={columns[index]} data-label={columns[index]}><div>{cell}</div></td>)}</tr>)}</tbody>
  </table>;
}

export function CustomerWorkspace() {
  const me = useMeQuery();
  if (me.isPending) return <LoadingState label="بارگذاری نشست…" />;
  if (me.data && (me.data.roles[0] === "sales" || me.data.roles[0] === "salesManager" || me.data.roles[0] === "finance")) {
    return <SalesCustomers canEdit={me.data.permissions.includes("customers.edit")}
      canCreate={me.data.roles[0] === "finance" && me.data.permissions.includes("customers.create")} />;
  }
  return <div className="container-app py-8 flex flex-col gap-6"><AccountList /></div>;
}

function SalesCustomers({ canEdit, canCreate }: { canEdit: boolean; canCreate: boolean }) {
  const params = useSearchParams();
  const customer = params.get("customer") ?? "";
  const target = params.get("tab") ?? "";
  const tab = Object.hasOwn(tabs, target) ? target as Tab : "info";
  const search = params.get("q") ?? "";
  const order = params.get("order");
  return <div className="invoice-page sales-customers" data-section="customers">
    {customer ? <CustomerProfile key={customer} id={customer} search={search} tab={tab} order={order} canEdit={canEdit} />
      : <CustomerDirectory search={search} canCreate={canCreate} />}
  </div>;
}

function CustomerDirectory({ search, canCreate }: { search: string; canCreate: boolean }) {
  const [creating, setCreating] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const query = useQuery({
    queryKey: [...queryKeys.customers.all, "sales-directory", search],
    placeholderData: keepPreviousData,
    queryFn: () => apiFetch<{ items: Row[]; roles: string[] }>(path + "?" + new URLSearchParams({ q: search })),
  });
  const setSearch = (value: string) => window.history.replaceState(null, "", customerHref(value));
  const reset = () => { setSearch(""); input.current?.focus(); };
  return <>
    <div className="page-head"><h1>مشتریان</h1>
      {canCreate ? <button className="btn primary" type="button" data-admin-customer="" onClick={() => setCreating(true)}>{"\uFF0B افزودن مشتری"}</button> : null}
    </div>
    <div className="customer-search">
      <input ref={input} type="search" aria-label="نام، شماره تماس یا کد مشتری" placeholder="نام، شماره تماس یا کد مشتری"
        value={search} onChange={(event) => setSearch(event.target.value)} maxLength={192} />
      <button className="btn subtle reset-toolbar" type="button" data-reset-toolbar onClick={reset}>پاک کردن فیلترها</button>
    </div>
    <div id="customer-results" aria-live="polite">
      {query.isPending ? <LoadingState />
        : query.isError ? <CustomerReadError retry={() => void query.refetch()} />
        : query.data.items.length ? <CustomerTable columns={["نام مشتری", "نوع مشتری", "شماره تماس", "کد مشتری", "پرونده"]}
          rows={query.data.items.map((row) => ({ id: row.id, cells: [
            <strong key="name">{accountName(row.name, row.phone)}</strong>,
            row.kind === "person" || row.kind === "company" ? <span className="pill" key="kind">{kindLabel(row.kind)}</span> : "—",
            code(formatPhoneFa(row.phone)), code(row.reference),
            <Link className="btn subtle" key="profile" href={customerHref(search, row.id, "info")}>مشاهده پرونده</Link>,
          ] }))} />
        : <div className="invoice-empty">{search ? <>مشتری‌ای با این جست‌وجو پیدا نشد.{" "}
          <button className="btn subtle" data-clear type="button" onClick={reset}>پاک کردن جست‌وجو</button></> : "مشتری‌ای در دسترس نیست."}</div>}
    </div>
    {creating ? <CustomerEditor roles={query.data?.roles ?? []} onClose={() => setCreating(false)} /> : null}
  </>;
}

function CustomerReadError({ retry }: { retry: () => void }) {
  return <div className="invoice-empty error">دریافت اطلاعات انجام نشد.{" "}
    <button className="btn subtle" data-retry type="button" onClick={retry}>تلاش دوباره</button></div>;
}

function CustomerProfile({ id, search, tab, order, canEdit }: { id: string; search: string; tab: Tab; order: string | null; canEdit: boolean }) {
  const query = useQuery({ queryKey: [...queryKeys.customers.all, "sales-profile", id],
    queryFn: () => apiFetch<Customer>(path + "?" + new URLSearchParams({ customer: id })),
  });
  const [editing, setEditing] = useState(false);
  const customer = query.data;
  const account = customer?.account;
  if (order && customer?.documents.some((doc) => doc.id === order)) {
    return <InvoiceDetail id={order} backHref={customerHref(search, id, tab)} manager={false} team={false} />;
  }
  const facts = account ? [
    ["نوع مشتری", kindLabel(account.kind)],
    ["شماره‌های اصلی", account.phones.length ? account.phones.map(({ number }, index) =>
      <span key={number}>{index ? "، " : ""}{code(formatPhoneFa(number))}</span>) : "—"],
    ["شهر", account.city || "—"], ["نشانی", account.address || "—"],
    ["ایمیل", account.email ? <bdi>{account.email}</bdi> : "—"],
    [account.kind === "company" ? "شناسهٔ ملی" : "کد ملی", code(account.nid)],
  ] as const : [];
  const documents = (customer?.documents ?? []).filter((doc) => doc.tab === tab);
  return <>
    <div className="page-head">
      <div><h1>{account ? accountName(account.name, account.phones[0]?.number) : "پرونده مشتری"}</h1>
        <p className="muted" id="customer-code">{account ? <>کد مشتری {code(account.reference)}</> : null}</p>
      </div>
      <Link className="btn subtle" href={customerHref(search)}>بازگشت به مشتریان</Link>
    </div>
    <div className="invoice-tabs customer-tabs" role="group" aria-label="پرونده مشتری">
      {Object.entries(tabs).map(([key, [label]]) => <button key={key} type="button" className="btn subtle"
        data-customer-tab={key} aria-pressed={key === tab}
        onClick={() => window.history.replaceState(null, "", customerHref(search, id, key as Tab))}>{label}</button>)}
    </div>
    <div id="customer-results" aria-live="polite">
      {query.isPending ? <LoadingState /> : query.isError ? query.error instanceof ApiError && query.error.status === 404
        ? <p className="invoice-empty">این پرونده مشتری در دسترس نیست.</p> : <CustomerReadError retry={() => void query.refetch()} />
        : order ? <p className="invoice-empty">این پیش‌فاکتور در دسترس نیست.</p>
        : account && tab === "info" ? <section className="card customer-profile">
          <div className="section-head"><h2>مشخصات مشتری</h2>
            {canEdit ? <button className="btn primary" type="button" data-admin-customer={id} onClick={() => setEditing(true)}>ویرایش اطلاعات</button> : null}
          </div>
          <dl className="customer-profile-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <h2>مخاطبان</h2>
          {account.contacts.length ? <CustomerTable columns={["نام", "سمت", "شماره تماس"]}
            rows={account.contacts.map((contact) => ({ id: contact.id, cells: [contact.name || "—", contact.role || "—", code(formatPhoneFa(contact.phone))] }))} />
            : <p className="hint">هنوز مخاطبی ثبت نشده است.</p>}
        </section>
        : documents.length ? <CustomerTable columns={[tab === "quotes" ? "شمارهٔ پیش‌فاکتور" : "شمارهٔ سفارش",
          tabs[tab][1], "مبلغ کل (تومان)", tabs[tab][2], "مشاهده"]}
          rows={documents.map((doc) => ({ id: doc.id, cells: [code(doc.id), invoiceDate(doc.date), invoiceAmount(doc.total),
            <span className="pill" key="status">{tab === "closed" ? doc.delivered ? "تحویل‌شده" : "بسته‌شده" : getStageByStep(doc.stage)?.label ?? "—"}</span>,
            <Link className="btn subtle" key="order" href={customerHref(search, id, tab, doc.id)}>مشاهده</Link>,
          ] }))} /> : <p className="invoice-empty">{tabs[tab][3]}</p>}
    </div>
    {editing && customer ? <CustomerEditor customer={customer} roles={customer.roles} onClose={() => setEditing(false)} /> : null}
  </>;
}

const blankAccount = { id: "", name: "", city: "", kind: "person", email: "", nid: "", address: "", updatedAt: 0,
  phones: [] as { number: string }[], contacts: [] as { id: string; name: string; role: string; phone: string }[] };

function CustomerEditor({ customer, roles, onClose }: { customer?: Customer; roles: string[]; onClose: () => void }) {
  const account = customer?.account ?? blankAccount;
  const creating = !customer;
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const nextKey = useRef(0);
  const [rows, setRows] = useState(() => account.contacts.map((contact) => ({ ...contact, key: contact.id })));
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (input: SalesCustomerSave | ReturnType<typeof salesCustomerCreate.parse>) =>
      apiFetch(path, { method: creating ? "POST" : "PATCH", json: input }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      onClose();
    },
    onError: (failure) => setError(failure instanceof ApiError
      ? Object.values(failure.fields ?? {})[0] ?? failure.message : "ذخیره انجام نشد. فرم را دوباره باز کنید."),
  });
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    const fields = new FormData(event.currentTarget);
    const get = (name: string) => String(fields.get(name) ?? "").trim();
    const result = (creating ? salesCustomerCreate : salesCustomerSave).safeParse({
      ...(creating ? {} : { id: account.id, updatedAt: account.updatedAt }), name: get("c-n"), city: get("c-c"), kind: get("c-k"),
      email: get("c-e"), nid: get("c-id"), address: get("c-ad"), phones: get("c-phones").split(/[،,]/),
      contacts: rows.map(({ id, key }) => ({ ...(id ? { id } : {}), name: get("cn-" + key), role: get("cr-" + key), phone: get("cp-" + key) })),
    });
    if (result.success) save.mutate(result.data);
    else setError(result.error.issues[0]?.message ?? "ورودی نامعتبر است.");
  };
  return <dialog className="admin-edit-dialog customer-edit-dialog dlg-wide" ref={dialog} aria-labelledby="customer-edit-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="dialog-head"><h2 id="customer-edit-title">{creating ? "مشتری جدید" : "ویرایش مشتری"}</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={onClose}>×</button>
    </header>
    <form className="dialog-body" onSubmit={submit} onInput={() => setError("")} noValidate>
      <div className="grid2">
        <label className="field"><span>نام مشتری</span><input className="input" id="c-n" name="c-n" defaultValue={account.name} /></label>
        <label className="field"><span>شهر</span><input className="input" id="c-c" name="c-c" defaultValue={account.city} /></label>
        <label className="field"><span>نوع مشتری</span><select className="select" id="c-k" name="c-k" defaultValue={account.kind === "company" ? "company" : "person"}>
          <option value="person">شخص</option><option value="company">شرکت</option></select></label>
        <label className="field"><span>ایمیل</span><input className="input" type="email" id="c-e" name="c-e" defaultValue={account.email} /></label>
        <label className="field"><span>کد / شناسه ملی</span><input className="input" id="c-id" name="c-id" defaultValue={account.nid} /></label>
        <label className="field"><span>آدرس</span><input className="input" id="c-ad" name="c-ad" defaultValue={account.address} /></label>
        <label className="field"><span>شماره‌های اصلی (با ویرگول جدا کنید)</span>
          <input className="input" id="c-phones" name="c-phones" defaultValue={account.phones.map(({ number }) => number).join("، ")} /></label>
      </div>
      <h4>مخاطب‌ها</h4>
      <div data-contacts>{rows.map((row, index) => <div className="admin-contact" data-contact-row={index} key={row.key}>
        <label className="field"><span>نام مخاطب</span><input className="input" data-cn name={"cn-" + row.key} defaultValue={row.name} /></label>
        <label className="field"><span>سمت</span><select data-cr name={"cr-" + row.key} defaultValue={row.role}>
          <option value="">انتخاب سمت</option>{[...new Set([...roles, row.role].filter(Boolean))].map((role) => <option key={role} value={role}>{role}</option>)}
        </select></label>
        <label className="field"><span>شماره تماس</span><input className="input ltr" data-cp name={"cp-" + row.key} defaultValue={row.phone} /></label>
        <button type="button" className="btn" data-contact-remove onClick={() => setRows((items) => items.filter(({ key }) => key !== row.key))}>حذف</button>
      </div>)}</div>
      <button type="button" className="btn" data-contact-add onClick={() => {
        const key = "new-" + nextKey.current++;
        setRows((items) => [...items, { id: "", name: "", role: "", phone: "", key }]);
      }}>افزودن مخاطب</button>
      <p className="red-t" role="alert" data-error>{error}</p>
      <div className="admin-edit-actions">
        <button type="submit" className="btn primary" disabled={save.isPending}>ذخیره</button>
        <button type="button" className="btn subtle" data-close onClick={onClose}>انصراف</button>
      </div>
    </form>
  </dialog>;
}
