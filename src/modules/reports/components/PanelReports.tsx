"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, DataTable } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { formatToman, toFaDigits } from "@core/formatting";
import { addDays, addMonths, diffDays, endOfMonth, formatJalaliFa, formatJalaliIso, instantToJalali, parseJalali, startOfMonth, weekdayIndex } from "@core/calendar";
import { LEAD_STAGES } from "@modules/leads/constants/STAGE";
import { FinanceHistoryDialog, nextFinanceAction, resultLabel } from "@modules/finance/components/FinanceFollowupDialog";
import { invoiceAmount, normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import type { PanelDueRow, PanelLeadRow, PanelProfit } from "../services/panel-report.service";
import "@/styles/globalCss/lead-team-report.css";

function usePanelReport<T>(view: string, filters: Record<string, string> = {}) {
  const query = new URLSearchParams({ view, ...filters });
  return useQuery({ queryKey: [...queryKeys.reports.all, "panel", view, filters],
    queryFn: () => apiFetch<T>("/api/reports/panels?" + query.toString()) });
}

export function LeadTeamPanelReport() {
  const [line, setLine] = useState("");
  const [owner, setOwner] = useState("");
  const query = usePanelReport<{ items: PanelLeadRow[] }>("lead-team", line ? { line } : {});
  const rows = query.data?.items ?? [];
  const columns = ["کارشناس", ...LEAD_STAGES.map((stage) => stage.label), "کل"];
  return <div className="lead-team-report">
    <header className="page-head"><h1>گزارش‌گیری سرنخ‌ها</h1></header>
    <section className="card">
      <div className="filters">
        <label>خط محصول<select id="report-line" value={line} onChange={(event) => setLine(event.target.value)}>
          <option value="">همه خطوط</option><option value="prod">تولیدی</option><option value="agency">نمایندگی</option>
        </select></label>
        <label>کارشناس<select id="report-owner" value={owner} onChange={(event) => setOwner(event.target.value)}>
          <option value="">همه کارشناسان</option>{rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar onClick={() => { setLine(""); setOwner(""); }}>پاک کردن فیلترها</button>
      </div>
      <div id="lead-report-results" aria-live="polite">
        {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} /> :
          <table className="data-table"><thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{rows.filter((row) => !owner || row.id === owner).map((row) => {
              const cells = [row.name, ...row.counts.map(toFaDigits), toFaDigits(row.total)];
              return <tr key={row.id}>{columns.map((label, index) => <td key={label} data-label={label}>{cells[index]}</td>)}</tr>;
            })}</tbody>
          </table>}
      </div>
    </section>
  </div>;
}

export function FinancePanelReport({ profit }: { profit: boolean }) {
  const upcoming = useSearchParams().get("tab") === "upcoming";
  const [today] = useState(() => instantToJalali(Date.now()));
  return <div className="accounting-page finance-report">
    <header className="page-head finance-report-head">
      <h1>گزارش مالی و سوددهی</h1>
      <p className="date finance-report-date" id="today"><span>امروز</span> {formatJalaliFa(today)}</p>
    </header>
    <nav className="account-tabs finance-report-tabs" aria-label="نماهای گزارش مالی">
      <Link className={profit ? "btn primary" : "btn"} href="#profit" scroll={false} aria-current={profit ? "page" : undefined}>سوددهی</Link>
      <Link className={profit ? "btn" : "btn primary"} href="#fin" scroll={false} aria-current={profit ? undefined : "page"}>پیگیری مالی</Link>
    </nav>
    {profit ? <ProfitView /> : <FollowupView key={upcoming ? "upcoming" : "late"} initialStatus={upcoming ? "upcoming" : "late"} inline />}
  </div>;
}

const ranges = [["week", "این هفته"], ["month", "این ماه"], ["previous", "ماه قبل"], ["year", "امسال"], ["custom", "بازهٔ دلخواه"]] as const;
type Range = typeof ranges[number][0];
function interval(range: Range) {
  const now = instantToJalali(Date.now());
  const previous = addMonths(now, -1);
  const start = range === "year" ? { jy: now.jy, jm: 1, jd: 1 } : range === "week" ? addDays(now, -weekdayIndex(now))
    : startOfMonth(range === "previous" ? previous : now);
  return { from: formatJalaliIso(start), to: formatJalaliIso(range === "previous" ? endOfMonth(previous) : now) };
}

function ProfitView() {
  const [range, setRange] = useState<Range>("month");
  const [active, setActive] = useState(() => interval("month"));
  const [draft, setDraft] = useState(active);
  const [error, setError] = useState("");
  const query = usePanelReport<PanelProfit>("profit", active);
  const choose = (key: Range) => {
    setRange(key);
    setError("");
    if (key === "custom") {
      document.getElementById("profit-from")?.focus();
      return;
    }
    const next = interval(key);
    setActive(next);
    setDraft(next);
  };
  const report = query.data;
  const label = report?.missing ? "سود فاکتورهای قابل محاسبه" : "سود خالص دوره";
  const money = (amount: number) => invoiceAmount(amount) + " تومان";
  return <div className="profit-report">
    <section className="profit-range">
      <div className="profit-heading">
        <h2>گزارش سوددهی</h2>
        <div className="account-tabs" role="group" aria-label="انتخاب نما">{ranges.map(([key, text]) =>
          <button type="button" className="btn" key={key} data-account-tab={key}
            aria-pressed={range === key} onClick={() => choose(key)}>{text}</button>)}</div>
      </div>
      <p className="hint" id="profit-period">بازهٔ فعال: {toFaDigits(active.from)} تا {toFaDigits(active.to)} · بر اساس تاریخ قطعی‌شدن فاکتور</p>
      <form id="profit-range-form" className="account-tools profit-tools" onSubmit={(event) => {
        event.preventDefault();
        const from = parseJalali(draft.from);
        const to = parseJalali(draft.to);
        if (!from || !to || diffDays(from, to) < 0) { setError("تاریخ شروع و پایان معتبر را به‌ترتیب انتخاب کنید."); return; }
        setError("");
        setRange("custom");
        setActive({ from: formatJalaliIso(from), to: formatJalaliIso(to) });
      }}>
        <label>از تاریخ<JalaliDatePicker id="profit-from" value={draft.from} onChange={(from) => setDraft({ ...draft, from })} /></label>
        <label>تا تاریخ<JalaliDatePicker id="profit-to" value={draft.to} onChange={(to) => setDraft({ ...draft, to })} /></label>
        <button className="btn primary" type="submit">اعمال بازه</button>
        <button className="btn subtle" id="profit-reset" type="button" onClick={() => choose("month")}>پاک کردن فیلترها</button>
        <p className="error" id="profit-range-error" role="alert">{error}</p>
      </form>
    </section>
    <div id="profit-results" aria-live="polite">
    {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} /> : null}
    {report ? <>
      <div className="profit-cards">
        {([["فروش خالص", money(report.sales)],
          [report.missing ? "سود ناخالص فاکتورهای قابل محاسبه" : "سود ناخالص", report.calculable ? money(report.gross) : "قابل محاسبه نیست"],
          [label, report.calculable ? money(report.net) : "قابل محاسبه نیست"]] as const).map(([title, value]) =>
          <section key={title}><span>{title}</span><strong>{value}</strong></section>)}
      </div>
      {report.missing ? <p className="hint">{toFaDigits(report.missing)} فاکتور بهای کامل ندارد. سود خالص کل دوره قابل محاسبه نیست.</p> : null}
      <div className="profit-grid">
        <section className="card">
          <h2>ریز محاسبه سود</h2>
          <dl className="profit-lines">
            {[
              ["فروش خالص", money(report.sales)], ["بهای تمام‌شده", report.calculable ? money(report.cost) : "ثبت نشده"],
              ...(report.direct ? [["هزینه‌های مستقیم", money(report.direct)]] : []),
              ["حقوق", money(report.salary)], ["سایر هزینه‌ها", money(report.other)], [label, report.calculable ? money(report.net) : "قابل محاسبه نیست"],
            ].map(([title, value]) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
          </dl>
        </section>
        <section className="card">
          <h2>روند سوددهی</h2>
          <p className="hint">{report.missing ? "سود تجمعی فاکتورهای قابل محاسبه" : "سود خالص تجمعی دوره"}</p>
          <ProfitTrend {...active} entries={report.trend} />
        </section>
      </div>
    </> : null}
    </div>
  </div>;
}

function ProfitTrend({ from, to, entries }: { from: string; to: string; entries: [string, number][] }) {
  if (!entries.length) return <p className="empty-state">دادهٔ قابل محاسبه برای نمودار وجود ندارد.</p>;
  const start = parseJalali(from)!;
  const span = diffDays(start, parseJalali(to)!);
  const values: [number, number][] = [[0, 0]];
  let sum = 0;
  for (const [date, change] of entries) {
    sum += change;
    values.push([diffDays(start, parseJalali(date)!), sum]);
  }
  values.push([span, sum]);
  const lo = Math.min(...values.map(([, value]) => value));
  const hi = Math.max(...values.map(([, value]) => value));
  const x = (day: number) => 12 + (day / Math.max(1, span)) * 576;
  const y = (value: number) => 132 - ((value - lo) / (hi - lo || 1)) * 116;
  const points = values.map(([day, value]) => x(day) + "," + y(value)).join(" ");
  const steps = Math.min(4, span);
  return <>
    <svg viewBox="0 0 600 150" className="profit-chart" role="img" aria-label="روند تجمعی سود بازه">
      <defs><linearGradient id="profit-area-fill" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stopColor="var(--palette-profit-fill-start)" /><stop offset="100%" stopColor="var(--palette-profit-fill-end)" />
      </linearGradient></defs>
      <polygon points={`${x(0)},${y(0)} ${points} ${x(span)},${y(0)}`} fill="url(#profit-area-fill)" />
      <line x1={12} x2={588} y1={y(0)} y2={y(0)} stroke="var(--palette-profit-axis)" />
      <polyline points={points} fill="none" stroke="var(--palette-panel-accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <div className="profit-axis" dir="ltr">{Array.from({ length: steps + 1 }, (_, index) => {
      const date = formatJalaliIso(addDays(start, Math.round(span * index / (steps || 1))));
      return <span key={date}>{toFaDigits(date)}</span>;
    })}</div>
  </>;
}

export function DashboardFollowup() {
  const view = useSearchParams().get("tab") === "upcoming" ? "upcoming" : "late";
  return <FollowupView key={view} initialStatus={view} inline />;
}

const dueTabs = [["late", "معوق"], ["upcoming", "سررسید ۱ تا ۲ روز آینده"]] as const;
type DueStatus = typeof dueTabs[number][0];

export function FollowupView({ inline = false, initialStatus = "late" }: { inline?: boolean; initialStatus?: DueStatus } = {}) {
  const query = usePanelReport<{ items: PanelDueRow[]; owners: { id: string; name: string }[] }>("followup");
  const [status, setStatus] = useState(initialStatus);
  const [owner, setOwner] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PanelDueRow | null>(null);
  const rows = query.data?.items ?? [];
  const owners = query.data?.owners ?? [];
  const keyword = normalizeInvoiceSearch(search);
  const filtered = rows.filter((row) => (status === "late" ? row.days < 0 : row.days > 0 && row.days <= 2)
    && (!owner || owner === row.ownerId)
    && [row.account, row.reference, row.orderId].some((value) => normalizeInvoiceSearch(value).includes(keyword)));

  // Inline layout and pagination follow the Management desk in Demo dashboard.js.
  if (inline) {
    const pageSize = 4;
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const visiblePage = Math.min(page, pages);
    const columns = ["مشتری", "شماره فاکتور", "مانده", "تاریخ سررسید", status === "late" ? "روز تأخیر" : "زمان باقی‌مانده", "کارشناس مسئول", "آخرین نتیجه", "اقدام بعدی", "سوابق"];
    return <section className="card inline-finance" aria-labelledby="due-title">
      <div className="section-head">
        <h2 id="due-title">گزارش پیگیری مالی</h2>
        <div className="pills" id="counts">{query.isSuccess ? <span className="pill">{toFaDigits(filtered.length)} سررسید</span> : null}</div>
      </div>
      <div className="tabs" role="group" aria-label="بازه سررسید">
        {dueTabs.map(([key, label]) => <button type="button" className="btn subtle" key={key} data-tab={key}
          aria-pressed={status === key} onClick={() => { setStatus(key); setPage(1); }}>{label}</button>)}
      </div>
      <div className="filters">
        <label><span className="muted">کارشناس فروش</span><select id="agent-filter" value={owner}
          onChange={(event) => { setOwner(event.target.value); setPage(1); }}>
          <option value="">همه کارشناسان</option>{owners.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label><span className="muted">جست‌وجو</span><input id="report-query" placeholder="نام مشتری یا شماره فاکتور"
          value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar
          onClick={() => { setSearch(""); setOwner(""); setPage(1); }}>پاک کردن فیلترها</button>
      </div>
      <div id="due-content" aria-live="polite">
        {query.isLoading ? <LoadingState /> : query.isError ? <>
          <p className="empty-state error">بارگذاری سررسیدها انجام نشد.</p>
          <button type="button" className="btn" data-retry onClick={() => void query.refetch()}>تلاش دوباره</button>
        </> : !filtered.length ? <p className="empty-state">سررسیدی در این فهرست پیدا نشد.</p> : <>
          <div className="due-table-scroll" role="region" aria-labelledby="due-title" tabIndex={0}>
            <table className="data-table report-table">
              <thead><tr>{columns.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{filtered.slice((visiblePage - 1) * pageSize, visiblePage * pageSize).map((row, index) => {
                const cells = [<strong key="account">{row.account}</strong>, <bdi key="reference">{row.reference}</bdi>,
                  <span key="amount"><bdi className="money">{invoiceAmount(row.amount ?? 0)}</bdi><small className="report-unit">تومان</small></span>,
                  <bdi key="due">{toFaDigits(row.due)}</bdi>, `${toFaDigits(Math.abs(row.days))} روز`, row.owner,
                  <span key="result" className={row.latest ? "pill" : "pill amber"}>{resultLabel(row)}</span>, nextFinanceAction(row),
                  <button key="history" type="button" className="btn" data-row={index} onClick={() => setSelected(row)}>مشاهده سوابق</button>];
                return <tr key={`${row.orderId}:${row.id}`}>{columns.map((label, column) => <td key={label} data-label={label}><div>{cells[column]}</div></td>)}</tr>;
              })}</tbody>
            </table>
          </div>
          {pages > 1 ? <div className="compact-paging">
            <button type="button" className="btn subtle" data-dues-page="-1" disabled={visiblePage === 1} onClick={() => setPage(visiblePage - 1)}>قبلی</button>
            <span className="muted">{toFaDigits(visiblePage)} از {toFaDigits(pages)}</span>
            <button type="button" className="btn subtle" data-dues-page="1" disabled={visiblePage === pages} onClick={() => setPage(visiblePage + 1)}>بعدی</button>
          </div> : null}
        </>}
      </div>
      {selected ? <FinanceHistoryDialog row={selected} onClose={() => setSelected(null)} /> : null}
    </section>;
  }

  return <Card className="stack gap-4">
    <h2 className="h2">گزارش پیگیری مالی</h2>
    <div className="toolbar" role="group" aria-label="سررسید">{dueTabs.map(([key, label]) =>
      <Button key={key} variant={status === key ? "primary" : "ghost"} aria-pressed={status === key} onClick={() => { setStatus(key); setPage(1); }}>{label}</Button>)}</div>
    <div className="toolbar panel-filter-bar">
      <label className="field">کارشناس فروش<select className="select" value={owner} onChange={(event) => { setOwner(event.target.value); setPage(1); }}>
        <option value="">همه کارشناسان</option>{owners.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <input className="input" type="search" aria-label="نام مشتری یا شماره فاکتور" placeholder="نام مشتری یا شماره فاکتور"
        value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      <Button variant="ghost" onClick={() => { setSearch(""); setOwner(""); setPage(1); }}>پاک کردن فیلترها</Button>
    </div>
    {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} />
      : <DataTable caption="گزارش پیگیری مالی" rows={filtered.slice((page - 1) * 10, page * 10)} rowKey={(row) => `${row.orderId}:${row.id}`} columns={[
        { key: "customer", header: "مشتری", render: (row) => row.account },
        { key: "invoice", header: "شماره فاکتور", render: (row) => <bdi>{row.reference}</bdi> },
        { key: "amount", header: "مانده", render: (row) => formatToman(row.amount) },
        { key: "due", header: "تاریخ سررسید", render: (row) => toFaDigits(row.due) },
        { key: "days", header: status === "late" ? "روز تأخیر" : "زمان باقی‌مانده", render: (row) => toFaDigits(Math.abs(row.days)) + " روز" },
        { key: "owner", header: "کارشناس مسئول", render: (row) => row.owner },
        { key: "result", header: "آخرین نتیجه", render: resultLabel },
        { key: "next", header: "اقدام بعدی", render: nextFinanceAction },
        { key: "history", header: "سوابق", render: (row) => <Button size="sm" variant="ghost" onClick={() => setSelected(row)}>مشاهده سوابق</Button> },
      ]} />}
    <div className="toolbar">
      <Button size="sm" variant="ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>قبلی</Button>
      <Button size="sm" variant="ghost" disabled={page * 10 >= filtered.length} onClick={() => setPage(page + 1)}>بعدی</Button>
    </div>
    {selected ? <FinanceHistoryDialog row={selected} onClose={() => setSelected(null)} /> : null}
  </Card>;
}
