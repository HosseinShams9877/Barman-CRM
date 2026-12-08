"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { instantToJalaliIso } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { invoiceAmount } from "@modules/orders/lib/invoiceDisplay";
import { ErrorState, LoadingState } from "@components/feedback";
import { useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { OrderDetail } from "@modules/orders/components/OrderDetail";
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
      {selected && <dialog ref={dialog} className="quote-launcher finance-review-launcher" aria-label="بررسی پرداخت"
        onClose={() => { setSelected(null); void query.refetch(); searchRef.current?.focus(); }}>
        <footer><button type="button" className="btn subtle" onClick={() => dialog.current?.close()}>بستن</button></footer>
        <div className="finance-review-content">{purchases ? <BuyDetail id={selected} /> : <OrderDetail id={selected} />}</div>
      </dialog>}
    </>
  );
}
