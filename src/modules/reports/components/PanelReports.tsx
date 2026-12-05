"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, DataTable } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { PageHeader } from "@components/shared/PageHeader";
import { JalaliDateInput } from "@components/shared";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { formatToman, toEnDigits, toFaDigits } from "@core/formatting";
import { addDays, addMonths, diffDays, endOfMonth, formatJalaliIso, instantToJalali, parseJalali, startOfMonth, weekdayIndex } from "@core/calendar";
import { LEAD_STAGES } from "@modules/leads/constants/STAGE";
import { FinanceFollowupDialog, nextFinanceAction, resultLabel } from "@modules/finance/components/FinanceFollowupDialog";
import type { PanelDueRow, PanelLeadRow, PanelProfit } from "../services/panel-report.service";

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
  return <div className="stack gap-4">
    <PageHeader title="گزارش‌گیری سرنخ‌ها" icon="chart" />
    <Card className="stack gap-4">
      <div className="toolbar panel-filter-bar">
        <label className="field">خط محصول<select className="select" value={line} onChange={(event) => setLine(event.target.value)}>
          <option value="">همه خطوط</option><option value="prod">تولیدی</option><option value="agency">نمایندگی</option>
        </select></label>
        <label className="field">کارشناس<select className="select" value={owner} onChange={(event) => setOwner(event.target.value)}>
          <option value="">همه کارشناسان</option>{rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <Button variant="ghost" onClick={() => { setLine(""); setOwner(""); }}>پاک کردن فیلترها</Button>
      </div>
      {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} />
        : <DataTable caption="گزارش‌گیری سرنخ‌ها" rows={rows.filter((row) => !owner || row.id === owner)} rowKey={(row) => row.id} columns={[
          { key: "owner", header: "کارشناس", render: (row) => row.name },
          ...LEAD_STAGES.map((stage, index) => ({ key: stage.key, header: stage.label, render: (row: PanelLeadRow) => toFaDigits(row.counts[index] ?? 0) })),
          { key: "total", header: "کل", render: (row) => toFaDigits(row.total) },
        ]} />}
    </Card>
  </div>;
}

export function FinancePanelReport({ profit }: { profit: boolean }) {
  return <div className="stack gap-4">
    <PageHeader title="گزارش مالی و سوددهی" icon="chart" />
    <div className="seg-tabs" role="tablist" aria-label="گزارش مالی و سوددهی">
      <Link href="#profit" role="tab" aria-selected={profit}>سوددهی</Link>
      <Link href="#fin" role="tab" aria-selected={!profit}>پیگیری مالی</Link>
    </div>
    {profit ? <ProfitView /> : <FollowupView />}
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
  const money = (amount: number) => formatToman(amount) + " تومان";
  return <>
    <Card className="stack gap-4">
      <h2 className="h2">گزارش سوددهی</h2>
      <div className="toolbar" role="group" aria-label="بازهٔ گزارش">{ranges.map(([key, text]) =>
        <Button key={key} aria-pressed={range === key} variant={range === key ? "primary" : "ghost"} onClick={() => choose(key)}>{text}</Button>)}</div>
      <p className="hint">بازهٔ فعال · {toFaDigits(active.from)} تا {toFaDigits(active.to)} · بر اساس تاریخ قطعی‌شدن فاکتور</p>
      <form className="toolbar panel-filter-bar" onSubmit={(event) => {
        event.preventDefault();
        const from = parseJalali(draft.from);
        const to = parseJalali(draft.to);
        if (!from || !to || diffDays(to, from) < 0) { setError("تاریخ شروع و پایان معتبر را به‌ترتیب انتخاب کنید."); return; }
        setError("");
        setRange("custom");
        setActive({ from: formatJalaliIso(from), to: formatJalaliIso(to) });
      }}>
        <JalaliDateInput id="profit-from" label="از تاریخ" value={draft.from} onChange={(from) => setDraft({ ...draft, from })} />
        <JalaliDateInput label="تا تاریخ" value={draft.to} onChange={(to) => setDraft({ ...draft, to })} />
        <Button type="submit">اعمال بازه</Button>
        <Button variant="ghost" onClick={() => choose("month")}>پاک کردن فیلترها</Button>
        {error ? <p className="field-error" role="alert">{error}</p> : null}
      </form>
    </Card>
    {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} /> : null}
    {report ? <>
      <div className="dash-grid">
        {([["فروش خالص", money(report.sales)],
          [report.missing ? "سود ناخالص فاکتورهای قابل محاسبه" : "سود ناخالص", report.calculable ? money(report.gross) : "قابل محاسبه نیست"],
          [label, report.calculable ? money(report.net) : "قابل محاسبه نیست"]] as const).map(([title, value]) =>
          <Card className="dash-tile" key={title}><span>{title}</span><b>{value}</b></Card>)}
      </div>
      {report.missing ? <p className="hint">{toFaDigits(report.missing)} فاکتور بهای کامل ندارد. سود خالص کل دوره قابل محاسبه نیست.</p> : null}
      <div className="report-columns">
        <Card className="stack gap-3">
          <h2 className="h3">ریز محاسبه سود</h2>
          <dl className="stack gap-2">
            {[
              ["فروش خالص", money(report.sales)], ["بهای تمام‌شده", report.calculable ? money(report.cost) : "ثبت نشده"],
              ...(report.direct ? [["هزینه‌های مستقیم", money(report.direct)]] : []),
              ["حقوق", money(report.salary)], ["سایر هزینه‌ها", money(report.other)], [label, report.calculable ? money(report.net) : "قابل محاسبه نیست"],
            ].map(([title, value]) => <div className="flex justify-between gap-3" key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
          </dl>
        </Card>
        <Card className="stack gap-3">
          <h2 className="h3">روند سوددهی</h2>
          <p className="hint">{report.missing ? "سود تجمعی فاکتورهای قابل محاسبه" : "سود خالص تجمعی دوره"}</p>
          <ProfitTrend {...active} entries={report.trend} />
        </Card>
      </div>
      <div><Link className="btn btn-ghost" href="#fin">پیگیری مالی</Link></div>
    </> : null}
  </>;
}

function ProfitTrend({ from, to, entries }: { from: string; to: string; entries: [string, number][] }) {
  if (!entries.length) return <p className="hint">دادهٔ قابل محاسبه برای نمودار وجود ندارد.</p>;
  const start = parseJalali(from)!;
  const span = diffDays(parseJalali(to)!, start);
  const values: [number, number][] = [[0, 0]];
  let sum = 0;
  for (const [date, change] of entries) {
    sum += change;
    values.push([diffDays(parseJalali(date)!, start), sum]);
  }
  values.push([span, sum]);
  const lo = Math.min(...values.map(([, value]) => value));
  const hi = Math.max(...values.map(([, value]) => value));
  const x = (day: number) => 12 + 576 * day / Math.max(1, span);
  const y = (value: number) => 132 - 116 * (value - lo) / (hi - lo || 1);
  const points = values.map(([day, value]) => x(day) + "," + y(value)).join(" ");
  const steps = Math.min(4, span);
  return <>
    <svg viewBox="0 0 600 150" role="img" aria-label="روند تجمعی سود بازه">
      <polygon points={`${x(0)},${y(0)} ${points} ${x(span)},${y(0)}`} fill="var(--color-success-subtle)" />
      <line x1={12} x2={588} y1={y(0)} y2={y(0)} stroke="var(--color-success)" />
      <polyline points={points} fill="none" stroke="var(--color-success-strong)" strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
    <div className="flex justify-between" dir="ltr">{Array.from({ length: steps + 1 }, (_, index) => {
      const date = formatJalaliIso(addDays(start, Math.round(span * index / (steps || 1))));
      return <bdi key={date}>{toFaDigits(date)}</bdi>;
    })}</div>
  </>;
}

export function FollowupView() {
  const query = usePanelReport<{ items: PanelDueRow[] }>("followup");
  const [status, setStatus] = useState("late");
  const [owner, setOwner] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PanelDueRow | null>(null);
  const rows = query.data?.items ?? [];
  const owners = new Map(rows.filter((row) => row.ownerId).map((row) => [row.ownerId, row.owner]));
  const filtered = rows.filter((row) => (status === "late" ? row.days < 0 : row.days > 0) && (!owner || owner === row.ownerId)
    && [row.account, row.reference, row.orderId].some((value) => toEnDigits(value).toLowerCase().includes(toEnDigits(search.trim()).toLowerCase())));
  return <Card className="stack gap-4">
    <h2 className="h2">گزارش پیگیری مالی</h2>
    <div className="toolbar" role="group" aria-label="سررسید">{[["late", "معوق"], ["soon", "سررسید ۱ تا ۲ روز آینده"]].map(([key, label]) =>
      <Button key={key} variant={status === key ? "primary" : "ghost"} aria-pressed={status === key} onClick={() => { setStatus(key!); setPage(1); }}>{label}</Button>)}</div>
    <div className="toolbar panel-filter-bar">
      <label className="field">کارشناس فروش<select className="select" value={owner} onChange={(event) => { setOwner(event.target.value); setPage(1); }}>
        <option value="">همه کارشناسان</option>{[...owners].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <input className="input" type="search" aria-label="نام مشتری یا شماره فاکتور" placeholder="نام مشتری یا شماره فاکتور"
        value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      <Button variant="ghost" onClick={() => { setSearch(""); setOwner(""); setPage(1); }}>پاک کردن فیلترها</Button>
    </div>
    {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} />
      : <DataTable caption="گزارش پیگیری مالی" rows={filtered.slice((page - 1) * 10, page * 10)} rowKey={(row) => row.id} columns={[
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
    {selected ? <FinanceFollowupDialog row={selected} onClose={() => setSelected(null)} /> : null}
  </Card>;
}
