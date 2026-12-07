"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Dialog } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { instantToJalaliIso } from "@core/calendar";
import { formatNumber, toEnDigits, toFaDigits } from "@core/formatting";
import { useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { OrderDetail } from "@modules/orders/components/OrderDetail";
import "@/styles/globalCss/production-desk.css";

const phases = [
  { label: "در حال تولید", stage: 7, status: "open", action: "ثبت تکمیل تولید", columns: ["اقلام تولیدی", "شروع واقعی", "پایان پیش‌بینی‌شده", "موعد تحویل"] },
  { label: "کنترل کیفیت", stage: 8, status: "open", action: "بررسی کیفیت", columns: ["اقلام تولیدی", "تاریخ تکمیل", "شروع واقعی", "موعد تحویل"] },
  { label: "تولیدشده‌ها", stage: 9, status: "open", action: "تعیین تکلیف", columns: ["تاریخ تکمیل", "درجه کیفیت", "وضعیت", "موعد تحویل"] },
  { label: "بایگانی‌شده‌ها", stage: null, status: "done", action: "جزئیات", columns: ["تاریخ تکمیل", "درجه کیفیت", "وضعیت نهایی", "تاریخ تعیین تکلیف"] },
] as const;

const searchLabel = "شماره سفارش یا نام مشتری";
const date = (instant?: number | null) => instant ? toFaDigits(instantToJalaliIso(instant)) : "تعیین نشده";

export function ProductionOrdersPanel() {
  const params = useSearchParams();
  const [index, setIndex] = useState(() => Math.min(3, Math.max(0, Math.trunc(Number(params.get("tab")) || 0))));
  const [q, setQ] = useState("");
  const [archive, setArchive] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const active = phases[index]!;
  const query = useOrdersQuery({ q: toEnDigits(q.trim()), stage: active.stage, status: active.status, ownerId: null, page, pageSize: 100 });
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 100));
  const headers = ["شماره سفارش", "مشتری", ...active.columns, "اقدام"];
  const rows = (query.data?.items ?? []).filter((row) => row.productionQueue?.items.length
    && (index !== 0 || row.productionQueue.startedAt)
    && (index !== 3 || !archive || archive === (row.deliveredAt ? "customer" : "warehouse")));
  return <div className="management-production production-orders">
    <h1>سفارش‌ها</h1>
    <div className="production-tools">
      <div id="order-tabs" role="group" aria-label="وضعیت سفارش‌ها">
        {phases.map((phase, i) => <button type="button" key={phase.label} className="btn" data-workflow-tab={i}
          aria-pressed={index === i} onClick={() => { setIndex(i); setPage(1); }}>
          <span className="workflow-step" aria-hidden="true">{toFaDigits(i + 1)}</span><span>{phase.label}</span>
        </button>)}
      </div>
      <input id="production-search" className="input" type="search" placeholder={searchLabel} aria-label={searchLabel}
        value={q} onChange={(event) => { setQ(event.target.value); setPage(1); }} />
      <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar onClick={() => { setQ(""); setPage(1); }}>پاک کردن فیلترها</button>
    </div>
    <select id="archive-filter" className="select" aria-label="وضعیت بایگانی" hidden={index !== 3} value={archive}
      onChange={(event) => { setArchive(event.target.value); setPage(1); }}>
      <option value="">همه وضعیت‌ها</option><option value="warehouse">ارسال‌شده به انبار</option><option value="customer">تحویل‌شده به مشتری</option>
    </select>
    <div id="production-status" role="status" hidden />
    <div id="production-queue" className="card">
      {query.isPending ? <LoadingState label="بارگذاری سفارش‌ها…" /> : query.isError
        ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : <>
          {index === 1 && <h2>در انتظار کنترل کیفیت</h2>}
          <table className="data-table production-table">
            <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
            <tbody>{rows.length ? rows.map((row) => {
              const queue = row.productionQueue!;
              const [first] = queue.items;
              const short = first ? `${first.productName}${queue.items.length > 1 ? ` + ${toFaDigits(queue.items.length - 1)} قلم`
                : ` · ${formatNumber(first.qty)} ${first.unit}`}` : "—";
              const grade = queue.grade ? `درجه ${toFaDigits(queue.grade)}` : "—";
              const status = row.deliveredAt ? "تحویل‌شده به مشتری" : "ارسال‌شده به انبار";
              const details = index === 0 ? [short, date(queue.startedAt), queue.end ? toFaDigits(queue.end) : "تعیین نشده", date(queue.deliveryDue)]
                : index === 1 ? [short, date(queue.completedAt ?? row.stageAt), date(queue.startedAt), date(queue.deliveryDue)]
                : index === 2 ? [date(queue.completedAt), grade, <span className="pill" key="status">در انتظار تعیین تکلیف</span>, date(queue.deliveryDue)]
                : [date(queue.completedAt), grade, <span className="pill" key="status">{status}</span>, date(row.deliveredAt ?? row.stageAt)];
              const values = [<bdi key="id">{toFaDigits(row.id)}</bdi>, row.accountName ?? "—", ...details,
                <button type="button" className={index === 3 ? "btn" : "btn primary"} key="action" data-workflow={row.id}
                  onClick={() => setSelected(row.id)}>{active.action}</button>];
              return <tr key={row.id}>{headers.map((label, i) => <td key={label} data-label={label}><div className="production-cell">{values[i]}</div></td>)}</tr>;
            }) : <tr><td className="production-empty" colSpan={headers.length}>سفارشی در این فهرست پیدا نشد.</td></tr>}</tbody>
          </table>
        </>}
    </div>
    {pages > 1 && <div className="toolbar"><button className="btn subtle" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</button>
      <span>{toFaDigits(page)} از {toFaDigits(pages)}</span><button className="btn subtle" type="button" disabled={page >= pages}
        onClick={() => setPage(page + 1)}>بعدی</button></div>}
    {selected ? <Dialog open size="lg" title={active.action} onClose={() => setSelected(null)}><OrderDetail id={selected} /></Dialog> : null}
  </div>;
}
