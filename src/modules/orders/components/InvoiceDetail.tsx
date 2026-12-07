"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LoadingState } from "@components/feedback";
import { formatNumber, toFaDigits } from "@core/formatting";
import { invoiceAmount, invoiceDate } from "../lib/invoiceDisplay";
import { invoiceSchedule } from "../lib/invoiceSchedule";
import { ORDER_STAGES, PAYMENT_KIND_LABELS } from "../constants";
import { useOrderDetailQuery } from "../hooks/useOrders";
import { usePrintTokenMutation } from "../hooks/useOrderMutations";
import type { OrderDetail as Order, OrderDetailNoMoney } from "../types/order.types";

export function InvoiceTable({ headers, rows, manager, team }: {
  headers: string[];
  rows: { key: string | number; cells: ReactNode[] }[];
  manager: boolean;
  team: boolean;
}) {
  return <table className={`data-table invoice-table ${manager ? "invoice-management" : team ? "invoice-team" : "invoice-sales"}`}>
    <thead><tr>{headers.map((label) => <th scope="col" key={label} data-label={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, cells }) => <tr key={key}>
      {headers.map((label, index) => <td data-label={label} key={label}><div>{cells[index]}</div></td>)}
    </tr>)}</tbody>
  </table>;
}

function Amount({ value }: { value: number }) {
  return <><bdi className="table-number">{invoiceAmount(value)}</bdi>{" "}<small className="invoice-unit">تومان</small></>;
}

function Facts({ entries }: { entries: [string, ReactNode][] }) {
  return <dl className="invoice-facts">{entries.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function PaymentSchedule({ order, manager, team }: { order: Order; manager: boolean; team: boolean }) {
  const [now] = useState(Date.now);
  const rows = invoiceSchedule(order, now);
  return <>
    {rows.length ? <div className="invoice-payment-scroll">
      <InvoiceTable manager={manager} team={team} headers={["روش", "مبلغ (تومان)", "سررسید", "تاریخ وصول", "وضعیت"]}
        rows={rows.map((row) => ({ key: row.id, cells: [
            PAYMENT_KIND_LABELS[row.kind], <bdi className="table-number" key="amount">{invoiceAmount(row.amount)}</bdi>,
            row.due ? <bdi>{toFaDigits(row.due)}</bdi> : row.planned && row.kind === "cash" ? "هنگام تأیید" : "—",
            row.paidAt ? <bdi>{toFaDigits(row.paidAt)}</bdi> : "—",
            <span className={row.late ? "pill amber" : "pill"} key="status">{row.status}</span>,
          ] }))} />
    </div> : <p className="muted">پرداختی برای این پرونده ثبت نشده است.</p>}
    <Facts entries={[
      ["وصول‌شده", order.hasRecordedPayments ? <Amount value={order.paid} /> : "ثبت نشده"],
      ["مانده", order.hasRecordedPayments ? <Amount value={Math.max(0, order.balance)} /> : "ثبت نشده"],
    ]} />
  </>;
}

export function InvoiceDetail({ id, backHref, manager, team }: { id: string; backHref: string; manager: boolean; team: boolean }) {
  const query = useOrderDetailQuery(id, "invoice");
  const print = usePrintTokenMutation();
  const router = useRouter();
  const order = query.data;
  const unavailable = (order: Order | OrderDetailNoMoney) =>
    order.status === "cancelled" || (order.stage < 2 && !order.confirmedAt);
  const back = <Link className="btn subtle" href={backHref}>بازگشت به فهرست</Link>;

  if (query.isPending) return <LoadingState label="بارگذاری فاکتور…" />;
  if (!order || unavailable(order)) {
    const recoverable = query.isError && ![400, 403, 404].includes(query.error.status);
    return <div className="card invoice-empty">
      {recoverable ? "دریافت پیش‌فاکتور انجام نشد." : "این پرونده در دسترس نیست."}{" "}{back}
      {recoverable && <button type="button" className="btn subtle" onClick={() => void query.refetch()}>تلاش دوباره</button>}
    </div>;
  }

  const amounts = "calc" in order ? order : null;
  const hasStock = order.items.some((item) => item.stockAtIssue !== undefined);
  return <>
    <div className="page-head">
      <div><h1>پیش‌فاکتور <bdi>{order.saleNumber ?? order.invoiceNumber ?? order.id}</bdi></h1><p>{order.accountName || "—"}</p></div>
      <div className="actions">{back}
        <button type="button" className="btn" disabled={print.isPending}
          onClick={() => print.mutate({ id: order.id, view: "invoice" }, {
            onSuccess: ({ token }) => router.push(`/print/orders/${encodeURIComponent(order.id)}?t=${encodeURIComponent(token)}`),
          })}>مشاهده PDF</button>
      </div>
    </div>
    {print.isError && <p className="error" role="alert">{print.error.message}</p>}
    <section className="card">
      <Facts entries={[
        ["پیش‌فاکتور به نام", order.contactName || "—"],
        ["کارشناس", order.ownerName || "—"],
        ["تاریخ صدور", invoiceDate(order.issuedAt)],
        ["تأیید مشتری", order.confirmedAt ? invoiceDate(order.confirmedAt) : "ثبت نشده"],
        ...(order.status === "done" ? [["وضعیت نهایی", order.deliveredAt ? "تحویل‌شده" : "بسته‌شده"] as [string, ReactNode]] : []),
        ...(amounts ? [["جمع کل", <Amount value={amounts.calc.total} key="total" />] as [string, ReactNode]] : []),
        ...(manager && amounts ? [[order.confirmedAt ? "سود خالص فاکتور" : "سود خالص برآوردی",
          typeof amounts.netProfit !== "number" ? "بهای تمام‌شده ناقص است" : <Amount value={amounts.netProfit} />] as [string, ReactNode]] : []),
      ]} />
    </section>
    <section className="card review-progress-card">
      <ol className="invoice-progress" aria-label="مسیر سفارش">
        {ORDER_STAGES.map(({ key, step, label }) => {
          const skipped = order.skipped.includes(step);
          const done = !skipped && (step < order.stage || order.status === "done");
          const at = order.times[String(step)] || order.times[key];
          return <li key={key} className={done ? "done" : undefined} aria-current={step === order.stage ? "step" : undefined}>
            <b>{done ? "✓" : toFaDigits(step)}</b><span>{label}</span><small>{skipped ? "عبور شده" : at ? invoiceDate(at) : ""}</small>
          </li>;
        })}
      </ol>
    </section>
    <section className="card invoice-box">
      <h2>اقلام پیش‌فاکتور</h2>
      <InvoiceTable manager={manager} team={team} headers={["محصول", "رنگ", "مقدار", ...(amounts ? ["فی", "مبلغ"] : []), ...(hasStock ? ["موجودی زمان صدور"] : [])]}
        rows={order.items.map((line) => ({ key: line.id, cells: [
          line.productName || line.productId, line.color || "—", `${formatNumber(line.qty)} ${line.unit}`,
          ...("price" in line ? [<Amount value={line.price} key="price" />, <Amount value={Math.round(line.price * line.qty * (1 - line.discount / 100))} key="amount" />] : []),
          ...(hasStock ? [line.stockAtIssue === undefined ? "—" : toFaDigits(line.stockAtIssue)] : []),
        ] }))} />
    </section>
    {amounts && <div className="invoice-detail-grid">
      <section className="card invoice-box invoice-costs">
        <div className="invoice-costs-head"><h2>تخفیف و هزینه‌ها</h2><small>مبالغ به تومان</small></div>
        <Facts entries={[
          ["جمع اقلام", invoiceAmount(amounts.calc.sub)],
          ["تخفیف", invoiceAmount(amounts.calc.disc) + (amounts.discPct ? ` · ${toFaDigits(amounts.discPct)}٪` : amounts.discAmt ? " · مبلغی" : "")],
          ["هزینهٔ حمل", invoiceAmount(amounts.ship)], ["هزینهٔ نصب", invoiceAmount(amounts.install)],
          ["مالیات", amounts.noVat ? "بدون مالیات" : invoiceAmount(amounts.calc.vat)],
          ["اعتبار", `${toFaDigits(order.validDays)} روز`], ["جمع کل", invoiceAmount(amounts.calc.total)],
        ]} />
      </section>
      <section className="card invoice-box">
        <h2>پرداخت‌ها و سررسیدها</h2>
        <PaymentSchedule order={amounts} manager={manager} team={team} />
      </section>
    </div>}
    {order.note && <section className="card invoice-box"><h2>توضیحات برای مشتری</h2><p>{order.note}</p></section>}
  </>;
}
