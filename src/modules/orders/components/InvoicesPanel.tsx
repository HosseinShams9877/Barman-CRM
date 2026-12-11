"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { LoadingState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { toFaDigits } from "@core/formatting";
import { useOrdersQuery } from "../hooks/useOrders";
import { invoiceAmount, invoiceDate, invoiceStageLabel } from "../lib/invoiceDisplay";
import type { OrderListParams, OrderListResult } from "../types/order.types";
import { InvoiceDetail, InvoiceTable } from "./InvoiceDetail";
import { NewOrderAction } from "./NewOrderAction";
import { OrderFormDialog } from "./OrderFormDialog";

type InvoiceState = NonNullable<OrderListParams["invoiceState"]>;
const states = [["quote", "پیش‌فاکتورها"], ["confirmed", "قطعی‌شده‌ها"], ["delivered", "تحویل‌شده‌ها"]] as const;
const searchLabel = "شماره پیش‌فاکتور یا نام مشتری";
const pageSize = 10;
const searchLimit = 128;

type Filters = { tab: InvoiceState; q: string; stage: number | null; page: number };

function invoicesHref({ tab, q, stage, page }: Filters, id?: string) {
  const params = new URLSearchParams();
  if (tab !== "quote") params.set("tab", tab);
  if (q) params.set("q", q);
  if (stage) params.set("stage", String(stage));
  if (page > 1) params.set("page", String(page));
  if (id) params.set("id", id);
  return "/invoices" + (params.size ? "?" + params : "");
}

export function InvoicesPanel() {
  const router = useRouter();
  const me = useMeQuery();
  const permissions = me.data?.permissions ?? [];
  const role = me.data?.roles[0];
  const manager = role === "management";
  const team = role === "management" || role === "salesManager" || role === "admin";
  const canView = permissions.includes("orders.view");
  const params = useSearchParams();
  const id = params.get("id");
  const tabParam = params.get("tab");
  const stageParam = Number(params.get("stage"));
  const pageParam = Number(params.get("page"));
  const tab = tabParam === "delivered" && manager ? "delivered" : tabParam === "confirmed" ? "confirmed" : "quote";
  const stage = Number.isInteger(stageParam) && stageParam >= 1 && stageParam <= 11 ? stageParam : null;
  const page = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const initial: Filters = { tab, q: (params.get("q") ?? "").slice(0, searchLimit), stage, page };

  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!canView) return <p className="error" role="alert">دسترسی به فاکتورها را ندارید.</p>;

  const canCreate = permissions.includes("orders.create") && (me.data?.panelFeatures?.includes("quoteCreate") ?? true);
  const quoteRole = role === "management" || role === "sales" || role === "salesManager" ? role : undefined;
  if (params.get("new") === "1") {
    return canCreate ? <OrderFormDialog open inline quoteRole={quoteRole} canRecordCosts={manager}
      onClose={() => router.replace(invoicesHref(initial))} /> : <p className="error" role="alert">دسترسی به ثبت پیش‌فاکتور را ندارید.</p>;
  }

  return <div className="invoice-page" data-invoice-role={role}>
    {id ? <InvoiceDetail id={id} backHref={invoicesHref(initial)} manager={manager} team={team} />
      : <InvoiceList
        initial={initial}
        manager={manager}
        team={team}
        canCreate={canCreate}
        showMoney={role === "sales" || permissions.includes("money.view")}
      />}
  </div>;
}

function InvoiceList({ initial, manager, team, canCreate, showMoney }: {
  initial: Filters;
  manager: boolean;
  team: boolean;
  canCreate: boolean;
  showMoney: boolean;
}) {
  // State from the address is authoritative, including when navigating back from a detail.
  // Keep the options while a same-tab query is loading so selection remains stable.
  const { tab, q, stage, page } = initial;
  const [previous, setPrevious] = useState<{ tab: InvoiceState; options: NonNullable<OrderListResult["invoiceStages"]> }>();
  const query = useOrdersQuery({ q, stage, status: null, ownerId: null, page, pageSize, invoiceState: tab });
  const data = query.data;
  if (data?.invoiceStages && (previous?.tab !== tab || previous?.options !== data.invoiceStages)) {
    setPrevious({ tab, options: data.invoiceStages });
  }
  const options = data?.invoiceStages ?? (previous?.tab === tab ? previous.options : []);
  const activeStage = data && !options.some((candidate) => candidate.stage === stage) ? null : stage;
  const current = { tab, q, stage: activeStage, page: data?.page ?? page };
  const currentHref = invoicesHref(current);
  const addressHref = invoicesHref(initial);

  useEffect(() => {
    if (currentHref !== addressHref) window.history.replaceState(null, "", currentHref);
  }, [addressHref, currentHref]);

  const update = (changes: Partial<Filters>) => {
    window.history.replaceState(null, "", invoicesHref({ ...current, ...changes }));
  };
  const clear = () => update({ q: "", stage: null, page: 1 });
  const filtered = Boolean(q || activeStage);
  const delivery = tab === "delivered";
  const confirmed = tab !== "quote";
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));
  const headers = ["شماره", "مشتری", ...(team ? ["ثبت‌کننده"] : []),
    delivery ? "تاریخ تحویل" : confirmed ? "تاریخ تأیید مشتری" : "تاریخ صدور",
    ...(showMoney ? ["مبلغ کل (تومان)", ...(manager ? ["سود خالص فاکتور (تومان)"] : [])] : []),
    "مرحلهٔ فعلی", ...(showMoney ? ["وضعیت پرداخت"] : []), "عملیات"];

  return <>
    <div className="page-head">
      <h1>{manager ? "فاکتورها" : "پیش‌فاکتورها"}</h1>
      {canCreate && <NewOrderAction className="primary" href={currentHref + (currentHref.includes("?") ? "&" : "?") + "new=1"}>ثبت فاکتور</NewOrderAction>}
    </div>
    <section className="card invoice-list">
      <div className="invoice-tabs" role="group" aria-label="نوع پرونده">
        {states.filter(([key]) => key !== "delivered" || manager).map(([key, label]) =>
          <button type="button" key={key} className="btn subtle" data-tab={key === "quote" ? "open" : key}
            aria-pressed={tab === key} onClick={() => update({ tab: key, stage: null, page: 1 })}>{label}</button>)}
      </div>
      <div className="invoice-filters">
        <input type="search" id="invoice-search" aria-label={searchLabel} placeholder={searchLabel}
          maxLength={searchLimit} value={q} onChange={(event) => update({ q: event.target.value, page: 1 })} />
        <label>مرحله
          <select id="invoice-stage" value={activeStage ?? ""} onChange={(event) => update({ stage: Number(event.target.value) || null, page: 1 })}>
            <option value="">همه مراحل</option>
            {options.map(({ stage, confirmed }) => <option key={stage} value={stage}>{invoiceStageLabel(stage, confirmed)}</option>)}
          </select>
        </label>
        <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={clear}>پاک کردن فیلترها</button>
      </div>
      <div id="invoice-results" aria-live="polite" aria-busy={query.isPending || undefined}>
        {query.isPending ? <LoadingState label="بارگذاری فاکتورها…" />
          : query.isError ? <div className="invoice-empty error" role="alert">دریافت پیش‌فاکتورها انجام نشد.{" "}
            <button type="button" className="btn subtle" onClick={() => void query.refetch()}>تلاش دوباره</button>
          </div>
          : data?.items.length ? <>
            <InvoiceTable headers={headers} manager={manager} team={team} rows={data.items.map((row) => {
              const href = invoicesHref(current, row.id);
              const financial = "calc" in row ? row : null;
              const profit = financial?.netProfit;
              const date = delivery ? row.deliveredAt : confirmed ? row.confirmedAt : row.issuedAt;
              const stageLabel = invoiceStageLabel(row.stage, Boolean(row.confirmedAt));
              const waiting = row.stage === 5 && !row.confirmedAt;
              const payment = !financial?.hasRecordedPayments ? "ثبت نشده"
                : financial.balance <= 0 && financial.calc.total > 0 ? "وصول کامل"
                  : financial.paid > 0 ? "پرداخت بخشی" : "در انتظار وصول";
              return { key: row.id, cells: [
                <Link className="invoice-id" href={href} key="number"><bdi>{row.saleNumber ?? row.invoiceNumber ?? row.id}</bdi></Link>,
                row.accountName || "—",
                ...(team ? [row.createdByName ?? row.ownerName ?? "—"] : []),
                <bdi className="table-number" key="date">{invoiceDate(date)}</bdi>,
                ...(showMoney ? [
                  <bdi className="table-number" key="total">{financial ? invoiceAmount(financial.calc.total) : "—"}</bdi>,
                  ...(manager ? [typeof profit === "number"
                    ? <Fragment key="profit"><strong className="invoice-profit" data-negative={profit < 0}>{invoiceAmount(profit)}</strong>
                      {!confirmed && <small className="muted"> برآوردی</small>}</Fragment>
                    : <span className="muted" title="بهای تمام‌شده ناقص است">ناقص</span>] : []),
                ] : []),
                <span className={waiting ? "pill invoice-stage amber" : "pill invoice-stage"} title={stageLabel} key="stage">
                  {row.stage === 6 ? "زمان‌بندی تولید" : waiting ? "انتظار تأیید مشتری" : stageLabel}
                </span>,
                ...(showMoney ? [confirmed ? <span className="pill">{payment}</span> : "—"] : []),
                <Link className="invoice-view" href={href} key="actions">مشاهده</Link>,
              ] };
            })} />
            {pages > 1 && <div className="invoice-paging">
              <button type="button" className="btn subtle" data-action="prev" disabled={current.page === 1} onClick={() => update({ page: current.page - 1 })}>صفحهٔ قبل</button>
              <span>{toFaDigits(current.page)} از {toFaDigits(pages)}</span>
              <button type="button" className="btn subtle" data-action="next" disabled={current.page === pages} onClick={() => update({ page: current.page + 1 })}>صفحهٔ بعد</button>
            </div>}
          </> : <div className="invoice-empty">
            {filtered ? "با جست‌وجو و فیلتر فعلی پرونده‌ای پیدا نشد." : delivery ? "هنوز فاکتور تحویل‌شده‌ای ندارید."
              : confirmed ? "هنوز پروندهٔ قطعی‌شده‌ای ندارید." : "پیش‌فاکتور صادرشده‌ای در این تب ندارید."}
            {filtered && <>{" "}<button type="button" className="btn subtle" onClick={clear}>پاک کردن فیلترها</button></>}
          </div>}
      </div>
    </section>
  </>;
}
