"use client";
import { useState } from "react";
import { Button, Card, DataTable, Dialog, type Column } from "@components/ui";
import { PageHeader } from "@components/shared/PageHeader";
import { ErrorState, LoadingState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { formatToman, toEnDigits, toFaDigits } from "@core/formatting";
import { instantToJalaliIso } from "@core/calendar";
import { ORDER_STAGES } from "../constants";
import { useOrdersQuery } from "../hooks/useOrders";
import { OrderDetail } from "./OrderDetail";
import { NewOrderAction } from "./NewOrderAction";
import type { OrderListItem, OrderListItemNoMoney, OrderListParams } from "../types/order.types";
type Row = OrderListItem | OrderListItemNoMoney;
type InvoiceState = NonNullable<OrderListParams["invoiceState"]>;
const filters = [["quote", "پیش‌فاکتورها"], ["confirmed", "قطعی‌شده‌ها"], ["delivered", "تحویل‌شده‌ها"]] as const;

export function InvoicesPanel() {
  const me = useMeQuery();
  const permissions = me.data?.permissions ?? [];
  const role = me.data?.roles[0];
  const manager = me.data?.roles.includes("management") ?? false;
  const [tab, setTab] = useState<InvoiceState>("quote");
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const query = useOrdersQuery({
    q: toEnDigits(search.trim()).replace(/[–—−]/g, "-"), stage: stage ? Number(stage) : null,
    status: null, ownerId: null, page, pageSize: 10, invoiceState: tab, excludeDelivered: manager && tab === "confirmed",
  }, permissions.includes("orders.view"));
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 10));
  const title = manager ? "فاکتورها" : "پیش‌فاکتورها";
  const columns: Column<Row>[] = [
    { key: "number", header: "شماره", render: (row) => <bdi>{row.saleNumber ?? row.invoiceNumber ?? row.id}</bdi> },
    { key: "customer", header: "مشتری", render: (row) => row.accountName || "—" },
    ...(role !== "sales" ? [{ key: "owner", header: "ثبت‌کننده", render: (row: Row) => row.createdByName ?? row.ownerName ?? "—" }] : []),
    { key: "date", header: tab === "delivered" ? "تاریخ تحویل" : tab === "confirmed" ? "تاریخ تأیید مشتری" : "تاریخ صدور",
      render: (row) => {
        const at = tab === "delivered" ? row.deliveredAt : tab === "confirmed" ? row.confirmedAt : row.createdAt;
        return at ? toFaDigits(instantToJalaliIso(at)) : "—";
      } },
    ...(permissions.includes("money.view") ? [
      { key: "total", header: "مبلغ کل (تومان)", render: (row: Row) => "calc" in row ? formatToman(row.calc.total) : "—" },
    ] : []),
    ...(manager ? [{ key: "profit", header: "سود خالص فاکتور (تومان)", render: (row: Row) => {
      const profit = "netProfit" in row ? row.netProfit : null;
      return typeof profit !== "number" ? <span className="text-muted" title="بهای تمام‌شده ناقص است">ناقص</span>
        : <><strong className="invoice-profit" data-negative={profit < 0}>{formatToman(profit)}</strong>{tab === "quote" ? <small className="text-muted"> برآوردی</small> : null}</>;
    } }] : []),
    { key: "stage", header: "مرحلهٔ فعلی", render: (row) => row.stage === 5 ? "در انتظار تأیید مشتری" : ORDER_STAGES.find((step) => step.step === row.stage)?.label || "—" },
    ...(permissions.includes("money.view") ? [
      { key: "payment", header: "وضعیت پرداخت", render: (row: Row) => "paid" in row && tab !== "quote"
        ? row.balance <= 0 ? "وصول کامل" : row.paid > 0 ? "پرداخت بخشی" : "در انتظار وصول" : "—" },
    ] : []),
    { key: "actions", header: "عملیات", render: (row) => <Button variant="ghost" size="sm" onClick={() => setSelected(row.id)}>مشاهده</Button> },
  ];
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!permissions.includes("orders.view")) return <ErrorState message="دسترسی به فاکتورها را ندارید." />;
  return <>
    <PageHeader title={title} icon="file">{permissions.includes("orders.create") ? <NewOrderAction canRecordCosts={manager}>ثبت فاکتور</NewOrderAction> : null}</PageHeader>
    <Card>
      <div className="toolbar" role="group" aria-label="وضعیت فاکتور">
        {filters.filter(([key]) => key !== "delivered" || manager).map(([key, label]) =>
          <Button key={key} variant={tab === key ? "primary" : "ghost"} aria-pressed={tab === key}
            onClick={() => { setTab(key); setStage(""); setPage(1); }}>{label}</Button>)}
      </div>
      <div className="toolbar panel-filter-bar">
        <input type="search" className="input" aria-label="شماره پیش‌فاکتور یا نام مشتری" placeholder="شماره پیش‌فاکتور یا نام مشتری"
          value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        <select className="select" aria-label="مرحله" value={stage} onChange={(event) => { setStage(event.target.value); setPage(1); }}>
          <option value="">همه مراحل</option>{ORDER_STAGES.filter((entry) => entry.step >= 2).map((entry) => <option value={entry.step} key={entry.key}>{entry.step === 5 ? "در انتظار تأیید مشتری" : entry.label}</option>)}
        </select>
        <Button variant="ghost" onClick={() => { setSearch(""); setStage(""); setPage(1); }}>پاک کردن فیلترها</Button>
      </div>
      {query.isLoading ? <LoadingState label="بارگذاری فاکتورها…" /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : <DataTable caption={title} rows={query.data?.items ?? []} rowKey={(row) => row.id} columns={columns} />}
      <div className="toolbar">
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>صفحهٔ قبل</Button>
        <span>{toFaDigits(page)} از {toFaDigits(pages)}</span>
        <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>صفحهٔ بعد</Button>
      </div>
    </Card>
    {selected ? <Dialog open size="lg" title="جزئیات فاکتور" onClose={() => setSelected(null)}><OrderDetail id={selected} /></Dialog> : null}
  </>;
}
