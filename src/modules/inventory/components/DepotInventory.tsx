"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@components/feedback";
import { Dialog } from "@components/ui";
import { apiFetch } from "@core/api";
import { formatNumber, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import { getStageByStep } from "@modules/orders/constants";
import { invoiceDate, normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import type { DepotStockDetail, DepotStockRow } from "../types/depot-stock.types";
import "@/styles/globalCss/depot-inventory.css";

const tabs = [["prod", "محصولات تولیدی"], ["agency", "محصولات نمایندگی"]] as const;
type Line = typeof tabs[number][0];
const pageSize = 10;
const amount = (row: DepotStockRow, qty: number) => formatNumber(qty) + " " + row.unit;
const rowId = (row: DepotStockRow) => JSON.stringify([row.productId, row.color, row.model, row.grade]);

function Table({ columns, rows, inventory = false }: {
  columns: string[]; rows: { id: string; cells: ReactNode[] }[]; inventory?: boolean;
}) {
  return <div className="table-wrap"><table className={inventory ? "tbl inventory-grid" : "tbl"}>
    <thead><tr>{columns.map((title) => <th scope="col" key={title}>{title}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, cells }) => <tr key={id}>{columns.map((title, index) =>
      <td key={title} data-label={title}><div>{cells[index]}</div></td>)}</tr>)}</tbody>
  </table></div>;
}

export function DepotInventory({ line }: { line: Line }) {
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState("");
  const [grade, setGrade] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<{ line: Line; row: DepotStockRow } | null>(null);
  const query = useQuery({
    queryKey: [...queryKeys.stock.list("depot"), "ledger", line],
    queryFn: () => apiFetch<{ items: DepotStockRow[] }>("/api/stock/depot?line=" + line),
  });
  const agency = line === "agency";
  const needle = normalizeInvoiceSearch(search);
  const items = query.data?.items ?? [];
  const suppliers = [...new Set(items.flatMap((row) => row.supplier ? [row.supplier] : []))];
  const grades = [...new Set(items.flatMap((row) => row.grade ? [row.grade] : []))];
  const rows = items.filter((row) => (agency ? !supplier || row.supplier === supplier : !grade || row.grade === grade)
    && normalizeInvoiceSearch([row.name, row.code, row.model, row.color, row.grade].join(" ")).includes(needle));
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const active = Math.min(pages, page);
  const clear = () => { setSearch(""); if (agency) setSupplier(""); else setGrade(""); setPage(1); };

  return <div className="depot-inventory">
    <h1>موجودی انبار</h1>
    <nav className="depot-tabs" aria-label="بخش‌های پنل">
      {tabs.map(([key, label]) => <Link href={"#stock-" + key} key={key} aria-current={line === key ? "page" : undefined}
        onClick={() => setPage(1)}>{label}</Link>)}
    </nav>
    <section className="depot-board">
      <div className="ld-bar">
        <input id="stock-search" className="input" type="search" aria-label="نام یا کد محصول" placeholder="جست‌وجوی نام یا کد محصول"
          value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        <select id="stock-filter" className="select" aria-label={agency ? "نمایندگی" : "درجه"} value={agency ? supplier : grade}
          onChange={(event) => { if (agency) setSupplier(event.target.value); else setGrade(event.target.value); setPage(1); }}>
          <option value="">{agency ? "همه نمایندگی‌ها" : "همه درجه‌ها"}</option>
          {(agency ? suppliers : grades).map((value) => <option key={value}>{value}</option>)}
        </select>
        <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={clear}>پاک کردن فیلترها</button>
      </div>
      {query.isPending ? <LoadingState label="محاسبه موجودی…" />
        : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          : !rows.length ? <div className="empty-state">
            <p>کالایی با این فیلترها پیدا نشد.</p>
            <button type="button" className="btn" data-stock-clear onClick={clear}>پاک‌کردن فیلترها</button>
          </div> : <Table inventory columns={["محصول", "رنگ", agency ? "نمایندگی" : "درجه", "موجودی کل", "رزروشده", "قابل تخصیص", "جزئیات"]}
            rows={rows.slice((active - 1) * pageSize, active * pageSize).map((row) => ({
              id: rowId(row), cells: [
                <span key="product"><b>{row.name}</b><small><bdi>{row.code}</bdi>{row.model ? ` · ${row.model}` : ""}</small></span>,
                row.color || "—", (agency ? row.supplier : row.grade) || "—", amount(row, row.onHand), amount(row, row.reserved),
                <span key="available"><strong className="stock-available">{amount(row, row.available)}</strong>
                  {row.available <= 0 && <small>{row.onHand <= 0 ? "ناموجود" : row.available < 0 ? "کسری موجودی" : "همه رزرو شده"}</small>}</span>,
                <button key="action" type="button" className="btn btn-sm stock-detail" data-stock-key={rowId(row)}
                  onClick={() => setSelected({ row, line })}>مشاهده</button>,
              ],
            }))} />}
      {pages > 1 && <div className="ld-bar">
        <button type="button" className="btn btn-sm" data-stock-page="-1" disabled={active <= 1} onClick={() => setPage(active - 1)}>قبلی</button>
        <span>{toFaDigits(active)} از {toFaDigits(pages)}</span>
        <button type="button" className="btn btn-sm" data-stock-page="1" disabled={active >= pages} onClick={() => setPage(active + 1)}>بعدی</button>
      </div>}
    </section>
    {selected && <DepotDetails key={rowId(selected.row)} {...selected} close={() => setSelected(null)} />}
  </div>;
}

function DepotDetails({ row, line, close }: { row: DepotStockRow; line: Line; close: () => void }) {
  const [holds, setHolds] = useState(false);
  const params = new URLSearchParams({ line, productId: row.productId, color: row.color, model: row.model, grade: row.grade });
  const query = useQuery({
    queryKey: [...queryKeys.stock.list("depot"), "ledger", line, rowId(row)],
    queryFn: () => apiFetch<{ detail: DepotStockDetail }>("/api/stock/depot?" + params),
  });
  const detail = query.data?.detail;
  const totals = detail ?? row;
  return <Dialog open size="lg" title={"جزئیات موجودی «" + row.name + "»"} onClose={close}>
    <div className="depot-stock-detail">
      <p className="hint">{[row.code, row.model, row.color, row.grade, row.supplier].filter(Boolean).join(" · ")}</p>
      <dl className="stock-summary">
        {([["موجودی کل", totals.onHand], ["رزروشده", totals.reserved], ["قابل تخصیص", totals.available]] as const)
          .map(([title, qty]) => <div key={title}><dt>{title}</dt><dd>{amount(row, qty)}</dd></div>)}
      </dl>
      <div className="depot-tabs" aria-label="جزئیات کالا">
        <button type="button" className="btn" data-stock-tab="history" aria-pressed={!holds} onClick={() => setHolds(false)}>گردش کالا</button>
        <button type="button" className="btn" data-stock-tab="holds" aria-pressed={holds} onClick={() => setHolds(true)}>رزروهای فعال</button>
      </div>
      <div data-stock-content aria-live="polite">
        {query.isPending ? <LoadingState label="بارگذاری گردش کالا…" />
          : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          : detail && (holds
            ? detail.holds.length ? <Table columns={["مرجع", "گیرنده", "رزرو", "تاریخ رزرو", "مرحله"]}
              rows={detail.holds.map((entry) => ({ id: entry.id, cells: [
                <bdi key="ref">{entry.reference ?? "—"}</bdi>, entry.recipient ?? "—", amount(row, entry.qty), invoiceDate(entry.at),
                entry.stage ? getStageByStep(entry.stage)?.label : "خروج دستی، در انتظار تحویل",
              ] }))} /> : <p className="empty-state">رزرو فعالی برای این کالا وجود ندارد.</p>
            : detail.history.length ? <Table columns={["تاریخ", "نوع گردش", "مقدار", "حواله یا رسید", "جایگاه ورود", "مانده پس از ثبت"]}
              rows={detail.history.map((entry) => ({ id: entry.id, cells: [
                invoiceDate(entry.at), entry.kind === "open" ? "موجودی اول دوره" : entry.qty < 0 ? "خروج" : "ورود",
                amount(row, Math.abs(entry.qty)), <bdi key="ref">{entry.reference ?? "—"}</bdi>, entry.location ?? "—", amount(row, entry.balance),
              ] }))} /> : <p className="empty-state">گردشی برای این کالا ثبت نشده است.</p>)}
      </div>
    </div>
  </Dialog>;
}
