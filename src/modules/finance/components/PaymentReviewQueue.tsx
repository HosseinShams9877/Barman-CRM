"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { instantToJalaliIso } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { invoiceAmount, invoiceDate } from "@modules/orders/lib/invoiceDisplay";
import { ErrorState, LoadingState } from "@components/feedback";
import { useOrderDetailQuery, useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { StageActions } from "@modules/orders/components/StageActions";
import { AGREED_HOW, PAYMENT_KIND_LABELS } from "@modules/orders/constants";
import type { OrderDetail } from "@modules/orders/types/order.types";
import { useBuysQuery } from "@modules/purchasing/hooks/useBuys";
import { BuyDetail } from "@modules/purchasing/components/BuyDetail";
import type { BuyListItem, BuyListItemNoMoney } from "@modules/purchasing/types/buy.types";

const PAGE_SIZE = 20;
type ReviewRow = { id: string; number: string; party: string; date: string; amount?: number };

const dateFormat = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short" });

export function PaymentReviewQueue() {
  const purchases = useSearchParams().get("queue") === "purchases";
  return (
    <section className="card review-queue-card" aria-labelledby="finance-queue-title">
      <h2 id="finance-queue-title">
        تأیید پرداخت‌ها
      </h2>
      <div className="invoice-tabs" role="group" aria-label="صف تأیید">
        <button className="btn" type="button" data-queue="sales" aria-pressed={!purchases}
          onClick={() => window.history.replaceState(null, "", "/?queue=sales")}>در انتظار تأیید مشتری</button>
        <button className="btn" type="button" data-queue="purchases" aria-pressed={purchases}
          onClick={() => window.history.replaceState(null, "", "/?queue=purchases")}>تأیید پرداخت خریدهای مدیر</button>
      </div>
      <ReviewList key={purchases ? "purchases" : "sales"} purchases={purchases} />
    </section>
  );
}

function ReviewList({ purchases }: { purchases: boolean }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { if (selected) dialog.current?.showModal(); }, [selected]);
  const q = toEnDigits(search.trim());
  const orders = useOrdersQuery(
    { q, page, pageSize: PAGE_SIZE, stage: 5, status: "open", ownerId: null },
    !purchases,
  );
  const buys = useBuysQuery(
    { q, page, pageSize: PAGE_SIZE, status: "ok", supplierId: null },
    purchases,
  );
  const query = purchases ? buys : orders;
  const rows: ReviewRow[] = purchases
    ? (buys.data?.items ?? []).map((buy: BuyListItem | BuyListItemNoMoney) => ({
        id: buy.id,
        number: buy.id,
        party: buy.supplierName ?? "—",
        date: buy.purchaseDate ?? buy.createdAt,
        amount: "calc" in buy ? buy.calc.total : undefined,
      }))
    : (orders.data?.items ?? []).map((order) => ({
        id: order.id,
        number: order.invoiceNumber ?? order.id,
        party: order.accountName ?? "—",
        date: order.issuedAt ? dateFormat.format(order.issuedAt) : instantToJalaliIso(order.stageAt),
        amount: "calc" in order ? order.calc.total : undefined,
      }));
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / PAGE_SIZE));
  const columns = [purchases ? "شماره خرید" : "شماره فاکتور", purchases ? "تأمین‌کننده" : "مشتری", "تاریخ", "مبلغ (تومان)", "اقدام"];

  function filter(value: string) {
    setSearch(value);
    setPage(1);
  }

  return (
    <>
      <div className="invoice-filters">
        <input
          type="search"
          ref={searchRef}
          placeholder="جست‌وجوی شماره یا نام"
          aria-label="جست‌وجوی شماره یا نام"
          value={search}
          onChange={(event) => filter(event.target.value)}
        />
        <button type="button" data-reset-toolbar className="btn subtle reset-toolbar" onClick={() => filter("")}>
          پاک کردن فیلترها
        </button>
      </div>
      <div className="finance-queue-result" aria-live="polite">
      {query.isLoading ? <LoadingState label="بارگذاری صف تأیید…" /> : null}
      {query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : null}
      {query.isSuccess && rows.length === 0 ? (
        <p className="hint">
          {q
            ? "نتیجه‌ای پیدا نشد."
            : purchases
              ? "خریدی در انتظار تأیید مالی نیست."
              : "فاکتوری در انتظار تأیید مشتری نیست."}
        </p>
      ) : null}
      {rows.length > 0 && <table className="data-table invoice-table">
        <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>{rows.map((row) => {
          const values = [<bdi key="number">{toFaDigits(row.number)}</bdi>, row.party, toFaDigits(row.date.replace(/\/0(\d)/g, "/$1")),
            row.amount === undefined ? "—" : invoiceAmount(row.amount),
            <Link key="action" className="btn review-open" data-finance-review
              href={(purchases ? "/buys/" : "/orders/") + encodeURIComponent(row.id)}
              onNavigate={(event) => { event.preventDefault(); setSelected(row.id); }}>بررسی</Link>];
          return <tr key={row.id}>{columns.map((column, index) => <td key={column} data-label={column}><div>{values[index]}</div></td>)}</tr>;
        })}</tbody>
      </table>}
      </div>
      {page > 1 || totalPages > 1 ? (
        <div className="desk-review-toolbar">
          <button type="button" className="btn subtle"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            صفحه قبل
          </button>
          <span>
            صفحه {toFaDigits(page)} از {toFaDigits(totalPages)}
          </span>
          <button type="button" className="btn subtle"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            صفحه بعد
          </button>
        </div>
      ) : null}
      {selected && <dialog ref={dialog} className={purchases ? "quote-launcher finance-review-launcher" : "quote-launcher finance-review-launcher finance-customer-review"} aria-label="بررسی پرداخت"
        onClose={() => { setSelected(null); void query.refetch(); searchRef.current?.focus(); }}>
        <header className="finance-review-header"><h2>{purchases ? "بررسی پرداخت خرید" : "بررسی پرداخت مشتری"}</h2>
          <button type="button" className="btn subtle" onClick={() => dialog.current?.close()}>بستن</button></header>
        <div className="finance-review-content">{purchases ? <BuyDetail id={selected} /> : <FinanceOrderReview id={selected} />}</div>
      </dialog>}
    </>
  );
}

function FinanceOrderReview({ id }: { id: string }) {
  const query = useOrderDetailQuery(id);
  const [confirmed, setConfirmed] = useState<OrderDetail>();
  const order = confirmed ?? (query.data && "calc" in query.data ? query.data : undefined);
  if (!order && query.isPending) return <LoadingState label="در حال بارگذاری پرداخت مشتری…" />;
  if (!order) return <ErrorState message={query.error?.message ?? "اطلاعات پرداخت قابل مشاهده نیست."}
    onRetry={() => void query.refetch()} />;

  const canReview = order.status === "open" && order.stage === 5;
  const terms = order.invoicePlan ?? order.quotePlan ?? [];
  const method = AGREED_HOW.find(({ key }) => key === order.agreed?.how)?.label;
  const payments = order.payments.filter((payment) => !payment.void && payment.amount > 0);
  const deferred = order.agreedCreditReceipts ?? [];
  return <div className="finance-order-review">
    <dl className="account-summary">
      <div><dt>پیش‌فاکتور</dt><dd><bdi>{toFaDigits(order.invoiceNumber ?? order.id)}</bdi></dd></div>
      <div><dt>مشتری</dt><dd>{order.accountName ?? "—"}</dd></div>
      <div><dt>مبلغ کل</dt><dd>{invoiceAmount(order.agreementTotal ?? order.calc.total)} تومان</dd></div>
    </dl>
    {canReview ? <StageActions order={order} financeReview onCustomerConfirmed={(record) => {
      if ("calc" in record) setConfirmed(record);
    }} /> : <div className="finance-review-records">
      <section><h3>شیوه پرداخت پیش‌فاکتور</h3>
        {terms.length ? <ul>{terms.map((term, index) => <li key={index}>{PAYMENT_KIND_LABELS[term.kind]} · {invoiceAmount(term.amount)} تومان{term.due ? " · " + toFaDigits(term.due) : ""}</li>)}</ul>
          : <p>شرایط پرداخت ثبت نشده است.</p>}
      </section>
      <section><h3>تأیید مشتری</h3><p>{method ?? "روش تأیید ثبت نشده است."}{order.agreed?.t ? " · " + invoiceDate(order.agreed.t) : ""}</p>
        {order.agreed?.note && <p>{order.agreed.note}</p>}</section>
      <section><h3>دریافت‌های ثبت‌شده</h3>
        {payments.length + order.cheques.length > 0 ? <ul>
          {payments.map((payment) => <li key={payment.id}>{payment.kind === "card" ? "کارت‌خوان" : "واریز نقدی / کارت‌به‌کارت"} · {invoiceAmount(payment.amount)} تومان · {toFaDigits(payment.date)}</li>)}
          {order.cheques.map((cheque) => <li key={cheque.id}>چک صیادی · {invoiceAmount(cheque.amount)} تومان · سررسید {toFaDigits(cheque.due)}</li>)}
        </ul> : <p>دریافتی ثبت نشده است.</p>}
        {deferred.length > 0 && <><h4>مانده با موعد پرداخت</h4><ul>{deferred.map((entry, index) =>
          <li key={index}>{invoiceAmount(entry.amount)} تومان · {toFaDigits(entry.due)}</li>)}</ul></>}
      </section>
    </div>}
  </div>;
}
