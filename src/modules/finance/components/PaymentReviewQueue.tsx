"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { instantToJalaliIso } from "@core/calendar";
import { formatToman, toEnDigits, toFaDigits } from "@core/formatting";
import { Button, DataTable, Dialog } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { OrderDetail } from "@modules/orders/components/OrderDetail";
import { useBuysQuery } from "@modules/purchasing/hooks/useBuys";
import { BuyDetail } from "@modules/purchasing/components/BuyDetail";
import type { BuyListItem, BuyListItemNoMoney } from "@modules/purchasing/types/buy.types";

const PAGE_SIZE = 20;
type ReviewRow = { id: string; party: string; date: string; amount?: number };

export function PaymentReviewQueue() {
  const purchases = useSearchParams().get("queue") === "purchases";
  return (
    <section className="card desk-review" aria-labelledby="desk-review-title">
      <h2 className="h3" id="desk-review-title">
        تأیید پرداخت‌ها
      </h2>
      <nav className="desk-review-toolbar" aria-label="صف تأیید پرداخت">
        <Link
          href="/"
          scroll={false}
          className={`btn ${!purchases ? "btn-primary" : ""}`}
          aria-current={!purchases ? "page" : undefined}
        >
          در انتظار تأیید مشتری
        </Link>
        <Link
          href="/?queue=purchases"
          scroll={false}
          className={`btn ${purchases ? "btn-primary" : ""}`}
          aria-current={purchases ? "page" : undefined}
        >
          تأیید پرداخت خریدهای مدیر
        </Link>
      </nav>
      <ReviewList key={purchases ? "purchases" : "sales"} purchases={purchases} />
    </section>
  );
}

function ReviewList({ purchases }: { purchases: boolean }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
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
        party: buy.supplierName ?? "—",
        date: buy.createdAt,
        amount: "calc" in buy ? buy.calc.total : undefined,
      }))
    : (orders.data?.items ?? []).map((order) => ({
        id: order.id,
        party: order.accountName ?? "—",
        date: instantToJalaliIso(order.stageAt),
        amount: "calc" in order ? order.calc.total : undefined,
      }));
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / PAGE_SIZE));

  function filter(value: string) {
    setSearch(value);
    setPage(1);
  }

  return (
    <>
      <div className="desk-review-toolbar">
        <input
          type="search"
          className="input"
          placeholder="جست‌وجوی شماره یا نام"
          aria-label="جست‌وجوی شماره یا نام"
          value={search}
          onChange={(event) => filter(event.target.value)}
        />
        <Button variant="ghost" onClick={() => filter("")} disabled={!search}>
          پاک کردن فیلترها
        </Button>
      </div>
      {query.isLoading ? <LoadingState label="بارگذاری صف تأیید…" /> : null}
      {query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : null}
      {query.isSuccess && rows.length === 0 ? (
        <p className="text-muted">
          {q
            ? "نتیجه‌ای پیدا نشد."
            : purchases
              ? "خریدی در انتظار تأیید مالی نیست."
              : "فاکتوری در انتظار تأیید مشتری نیست."}
        </p>
      ) : null}
      {rows.length > 0 ? (
        <DataTable
          caption="صف تأیید پرداخت"
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "id",
              header: purchases ? "شماره خرید" : "شماره فاکتور",
              render: (row) => <bdi>{toFaDigits(row.id)}</bdi>,
            },
            {
              key: "party",
              header: purchases ? "تأمین‌کننده" : "مشتری",
              render: (row) => row.party,
            },
            { key: "date", header: "تاریخ", render: (row) => <bdi>{toFaDigits(row.date)}</bdi> },
            {
              key: "amount",
              header: "مبلغ (تومان)",
              render: (row) => (row.amount === undefined ? "—" : formatToman(row.amount)),
            },
            {
              key: "actions",
              header: "اقدام",
              render: (row) => (
                <Button size="sm" variant="ghost" onClick={() => setSelected(row.id)}>
                  بررسی
                </Button>
              ),
            },
          ]}
        />
      ) : null}
      {page > 1 || totalPages > 1 ? (
        <div className="desk-review-toolbar">
          <Button
            size="sm"
            variant="ghost"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            صفحه قبل
          </Button>
          <span>
            صفحه {toFaDigits(page)} از {toFaDigits(totalPages)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            صفحه بعد
          </Button>
        </div>
      ) : null}
      {selected ? (
        <Dialog
          open
          size="lg"
          title={purchases ? "بررسی پرداخت خرید" : "بررسی پرداخت مشتری"}
          onClose={() => setSelected(null)}
        >
          {purchases ? <BuyDetail id={selected} /> : <OrderDetail id={selected} />}
        </Dialog>
      ) : null}
    </>
  );
}
