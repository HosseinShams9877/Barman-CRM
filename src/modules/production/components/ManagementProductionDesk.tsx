"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ErrorState, LoadingState } from "@components/feedback";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { instantToJalaliIso, parseJalaliIso } from "@core/calendar";
import { formatNumber, toFaDigits } from "@core/formatting";
import { useCatalogMaterialsQuery, useCatalogProductsQuery } from "@modules/inventory/hooks/useCatalog";
import { useOrderDetailQuery, useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { useStageActionMutation } from "@modules/orders/hooks/useOrderMutations";
import { normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import type { OrderListItemNoMoney } from "@modules/orders/types/order.types";
import { JobFormDialog } from "./JobFormDialog";
import "@/styles/globalCss/production-desk.css";

type Order = OrderListItemNoMoney;
type Queue = NonNullable<Order["productionQueue"]>;
type Entry = { order: Order; queue: Queue };
const searchLabel = "شماره سفارش یا نام مشتری";
const normalize = (term: string) => normalizeInvoiceSearch(term).replace(/[\s‌]/g, "");
const dateLabel = (value: number | null) => value ? toFaDigits(instantToJalaliIso(value)) : "تعیین نشده";

function ProductionTable({ columns, rows, empty }: { columns: string[]; rows: { id: string; cells: ReactNode[] }[]; empty: string }) {
  return <table className="data-table production-table">
    <thead><tr>{columns.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map(({ id, cells }) => <tr key={id}>{columns.map((label, index) =>
      <td data-label={label} key={label}><div className="production-cell">{cells[index]}</div></td>)}</tr>)
      : <tr><td className="production-empty" colSpan={columns.length}>{empty}</td></tr>}</tbody>
  </table>;
}

export function ManagementProductionDesk({ canEdit, canStart }: { canEdit: boolean; canStart: boolean }) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<{ text: string; href: string; label: string } | null>(null);
  const params = { q: "", page: 1, pageSize: 200, status: "open" as const, ownerId: null };
  const waiting = useOrdersQuery({ ...params, stage: 6 });
  const ready = useOrdersQuery({ ...params, stage: 7 });
  const needle = normalize(search);
  const entries: Entry[] = [...waiting.data?.items ?? [], ...ready.data?.items ?? []].flatMap((order) => {
    const queue = order.productionQueue;
    if (!queue?.items.length || queue.startedAt || (order.stage === 6 && queue.acceptedAt)) return [];
    if (order.stage === 7 && !queue.end) return [];
    if (![order.id, order.invoiceNumber ?? "", order.accountName ?? ""].some((value) => normalize(value).includes(needle))) return [];
    return [{ order, queue }];
  }).sort((a, b) => (a.queue.deliveryDue ?? Infinity) - (b.queue.deliveryDue ?? Infinity));

  return <div className="management-production">
    <h1>میز کار مدیر تولید</h1>
    <div className="production-tools">
      <strong>پذیرش و شروع تولید</strong>
      {canEdit && <button className="btn" type="button" data-stock-production onClick={() => setCreating(true)}>{"\uFF0B"} تولید برای انبار</button>}
      <input className="input" id="production-search" type="search" aria-label={searchLabel} placeholder={searchLabel}
        value={search} onChange={(event) => setSearch(event.target.value)} />
      <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={() => setSearch("")}>پاک کردن فیلترها</button>
    </div>
    <div id="production-status" role="status" hidden={!notice}>
      {notice && <>{notice.text} <Link href={notice.href}>{notice.label}</Link></>}
    </div>
    <div id="production-queue" className="card">
      {waiting.isPending || ready.isPending ? <LoadingState label="بارگذاری سفارش‌ها…" />
        : waiting.isError || ready.isError ? <ErrorState message={(waiting.error ?? ready.error)?.message ?? "دریافت سفارش‌ها انجام نشد."}
          onRetry={() => { void waiting.refetch(); void ready.refetch(); }} />
          : <ProductionTable columns={["شماره سفارش", "مشتری", "اقلام تولیدی", "موعد تحویل", "اقدام"]}
            empty={needle ? "سفارشی مطابق جست‌وجو پیدا نشد." : "سفارشی برای پذیرش یا شروع تولید وجود ندارد."}
            rows={entries.map(({ order, queue }) => {
              const first = queue.items[0]!;
              return { id: order.id, cells: [
                <bdi key="id">{toFaDigits(order.id)}</bdi>, order.accountName ?? "—",
                <span key="line">{first.productName}{queue.items.length > 1 ? " + " + toFaDigits(queue.items.length - 1) + " قلم"
                  : <small>{first.color} {formatNumber(first.qty)} {first.unit}</small>}</span>,
                dateLabel(queue.deliveryDue), canStart ? <button className="btn primary" type="button" key="review"
                  data-order={order.id} onClick={() => setEditing({ order, queue })}>بررسی و پذیرش</button> : "—",
              ] };
            })} />}
    </div>
    {creating && <JobFormDialog onClose={() => setCreating(false)} onCreated={(id) => setNotice({
      text: "تولید " + toFaDigits(id) + " ثبت شد.", href: "/production#stock", label: "مشاهده سفارش",
    })} />}
    {editing && <ProductionReview entry={editing} close={() => setEditing(null)} onStarted={() => setNotice({
      text: "سفارش به «در حال تولید» منتقل شد.", href: "/production/orders", label: "مشاهده سفارش‌های در حال تولید",
    })} />}
  </div>;
}

function ProductionReview({ entry, close, onStarted }: { entry: Entry; close: () => void; onStarted: () => void }) {
  const { order, queue } = entry;
  const modal = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { modal.current?.showModal(); }, []);
  const [start] = useState(() => instantToJalaliIso(Date.now()));
  const [end, setEnd] = useState(queue.end);
  const [endError, setEndError] = useState("");
  const [error, setError] = useState("");
  const stage = useStageActionMutation();
  const detail = useOrderDetailQuery(order.id);
  const products = useCatalogProductsQuery();
  const materials = useCatalogMaterialsQuery();
  const needs = new Map<string, number>();
  for (const line of queue.items) {
    const product = products.data?.items.find((item) => item.id === line.productId);
    for (const row of product?.bom ?? []) needs.set(row.materialId, (needs.get(row.materialId) ?? 0) + line.qty * row.qty);
  }
  const closeModal = () => modal.current?.close();

  async function registerStart() {
    setError("");
    const expiry = parseJalaliIso(end);
    if (!expiry || expiry < start) {
      setEndError(expiry ? "پایان باید برابر یا بعد از شروع باشد." : "تاریخ پایان را انتخاب کنید.");
      return;
    }
    try {
      if ((detail.data?.stage ?? order.stage) === 6) {
        await stage.mutateAsync({ id: order.id, data: { action: "paccept", start, end: expiry, startNow: true } });
      } else {
        await stage.mutateAsync({ id: order.id, data: { action: "startProduction", end: expiry } });
      }
      onStarted();
      closeModal();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "ثبت شروع انجام نشد. دوباره تلاش کنید.");
      void detail.refetch();
    }
  }
  return <dialog id="production-dialog" ref={modal} aria-labelledby="production-title" onClose={close}
    onCancel={(event) => { if (stage.isPending) event.preventDefault(); }}>
    <header className="dialog-head"><h2 id="production-title">پذیرش و شروع تولید</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={closeModal} disabled={stage.isPending}>×</button>
    </header>
    <form className="dialog-body" onSubmit={(event) => { event.preventDefault(); if (!stage.isPending) void registerStart(); }} noValidate>
      <div className="production-facts">
        <span>سفارش <bdi>{toFaDigits(order.id)}</bdi></span><span>مشتری <strong>{order.accountName ?? "—"}</strong></span>
        <span>موعد تحویل <strong>{dateLabel(queue.deliveryDue)}</strong></span>
      </div>
      <ProductionTable columns={["محصول", "رنگ یا مدل", "مقدار"]} empty="" rows={queue.items.map((line, index) => ({
        id: String(index), cells: [line.productName, line.color || "—", formatNumber(line.qty) + " " + line.unit],
      }))} />
      <h3>نیاز مواد</h3>
      {products.isPending || materials.isPending ? <LoadingState label="بارگذاری مواد…" />
        : products.isError || materials.isError ? <p className="error">{(products.error ?? materials.error)?.message}</p>
          : <ProductionTable columns={["ماده اولیه", "نیاز", "موجودی", "وضعیت"]} empty="ماده‌ای برای این سفارش ثبت نشده است."
            rows={[...needs.entries()].map(([id, qty]) => {
              const material = materials.data?.items.find((row) => row.id === id);
              return { id, cells: [material?.name ?? id, formatNumber(qty) + " " + (material?.unit ?? ""),
                formatNumber(material?.onHand ?? 0), (material?.onHand ?? 0) >= qty ? "کافی" : "کسری"] };
            })} />}
      <div className="production-dates"><div>شروع واقعی <strong>{toFaDigits(start)}</strong></div>
        <label className="field">تاریخ پایان پیش‌بینی‌شده
          <JalaliDatePicker id="production-end" value={end} disabled={stage.isPending}
            onChange={(value) => { setEnd(value); setEndError(""); }} />
          <small className="error" id="end-error">{endError}</small>
          <small id="production-warning" role="status">{queue.deliveryDue && end > instantToJalaliIso(queue.deliveryDue)
            ? "پایان پیش‌بینی‌شده بعد از موعد تحویل است." : ""}</small>
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn primary" type="submit" disabled={stage.isPending}>قبول سفارش و شروع تولید</button>
        <button className="btn" type="button" data-close disabled={stage.isPending} onClick={closeModal}>انصراف</button>
      </div>
    </form>
  </dialog>;
}
