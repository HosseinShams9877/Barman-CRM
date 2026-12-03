"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Card, DataTable, Dialog, type Column } from "@components/ui";
import { PageHeader } from "@components/shared/PageHeader";
import { ErrorState, LoadingState } from "@components/feedback";
import { instantToJalaliIso } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { OrderDetail } from "@modules/orders/components/OrderDetail";
import type { OrderListItemNoMoney } from "@modules/orders/types/order.types";

const phases = [
  { label: "در حال تولید", stage: 7, status: "open", action: "ثبت تکمیل تولید" },
  { label: "کنترل کیفیت", stage: 8, status: "open", action: "ثبت کنترل کیفیت" },
  { label: "تولیدشده‌ها", stage: 9, status: "open", action: "جزئیات" },
  { label: "بایگانی‌شده‌ها", stage: null, status: "done", action: "جزئیات" },
] as const;

export function ProductionOrdersPanel({ pending = false }: { pending?: boolean }) {
  const [index, setIndex] = useState(0);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const active = pending ? { stage: 6, status: "open" as const, action: "بررسی و پذیرش", label: "سفارش‌های در انتظار پذیرش" } : phases[index]!;
  const query = useOrdersQuery({ q: toEnDigits(q.trim()), stage: active.stage, status: active.status, ownerId: null, page, pageSize: 20 });
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 20));
  const columns: Column<OrderListItemNoMoney>[] = [
    { key: "id", header: "شماره سفارش", render: (row) => <bdi>{toFaDigits(row.saleNumber ?? row.invoiceNumber ?? row.id)}</bdi> },
    { key: "customer", header: "مشتری", render: (row) => row.accountName ?? "—" },
    { key: "items", header: "اقلام سفارش", render: (row) => toFaDigits(row.itemCount) + " قلم" },
    { key: "date", header: "تاریخ ثبت", render: (row) => row.createdAt ? toFaDigits(instantToJalaliIso(row.createdAt)) : "—" },
    { key: "status", header: "وضعیت", render: () => active.label },
    { key: "action", header: "اقدام", render: (row) => <Button variant="ghost" size="sm" onClick={() => setSelected(row.id)}>{active.action}</Button> },
  ];
  return <>
    <PageHeader title={pending ? "میز کار مدیر تولید" : "سفارش‌ها"} icon="factory">
      {pending ? <Link className="btn btn-primary" href="/production#stock">تولید برای انبار</Link> : null}
    </PageHeader>
    <Card>
      {!pending ? <nav className="toolbar" aria-label="مرحله سفارش‌های تولید">
        {phases.map((phase, i) => <Button key={phase.label} variant={i === index ? "primary" : "ghost"} aria-pressed={i === index} onClick={() => { setIndex(i); setPage(1); }}>{phase.label}</Button>)}
      </nav> : null}
      <div className="toolbar panel-filter-bar">
        <input className="input" type="search" placeholder="شماره سفارش یا نام مشتری" aria-label="شماره سفارش یا نام مشتری" value={q}
          onChange={(event) => { setQ(event.target.value); setPage(1); }} />
        <Button variant="ghost" onClick={() => { setQ(""); setPage(1); }}>پاک کردن فیلترها</Button>
      </div>
      {query.isLoading ? <LoadingState label="بارگذاری سفارش‌ها…" /> : query.isError
        ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : <DataTable caption={active.label} rows={query.data?.items ?? []} rowKey={(row) => row.id} columns={columns} />}
      {pages > 1 ? <div className="toolbar"><Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</Button>
        <span>{toFaDigits(page)} از {toFaDigits(pages)}</span><Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>بعدی</Button></div> : null}
    </Card>
    {selected ? <Dialog open size="lg" title={active.action} onClose={() => setSelected(null)}><OrderDetail id={selected} /></Dialog> : null}
  </>;
}
