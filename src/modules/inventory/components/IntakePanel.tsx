"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, DataTable, Dialog, type Column } from "@components/ui";
import { PageHeader } from "@components/shared/PageHeader";
import { ErrorState, LoadingState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { instantToJalaliIso } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { inspectionImageError, inspectionImageLimit, inspectionImageTypes, intakeCategories, type IntakeCommand, type IntakeVoucher, type ReportedLine } from "../schemas/intake.schema";
import { useDepotLocations } from "../hooks/useDepotLocations";
import { invalidateInventory } from "../queries/invalidations";
import { normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import "@/styles/globalCss/stock-review.css";

type Variant = "queue" | "issues" | "receipts";
type Issue = IntakeVoucher["issues"][number];
type Receipt = IntakeVoucher["receipts"][number];
type DisplayRow = { key: string; voucher: IntakeVoucher; issue?: Issue; receipt?: Receipt };
const states: Record<string, string> = { pending: "در انتظار بررسی مدیریت", approved: "مجاز به ورود", returned: "برگشت برای اصلاح", resolved: "تعیین‌تکلیف‌شده" };
const decisions = { keep: "پذیرش و پیگیری مانده", close: "پذیرش و مختومه کردن", return: "پیگیری اصلاح یا تکمیل", reject: "رد دریافت" } as const;
const depotDecisions = { keep: "مقدار دریافتی پذیرفته شود، حواله باز بماند", close: "مقدار دریافتی پذیرفته و حواله بسته شود", return: "برای اصلاح به انبار برگردد" } as const;
const depotDecisionHelp = {
  keep: "انباردار مقدار دریافتی را ثبت می‌کند. مانده برای تحویل بعدی باز می‌ماند.",
  close: "انباردار مقدار دریافتی را ثبت می‌کند و انتظار برای مانده پایان می‌یابد.",
  return: "انباردار حواله را دوباره بررسی می‌کند. این تصمیم مجوز ثبت ورود نمی‌دهد.",
} as const;
function date(at: number) { return at > 0 ? toFaDigits(instantToJalaliIso(at)) : "—"; }
function qty(value: number) { return toFaDigits(String(value).replace(".", "٫")); }
function inputQty(value: string) {
  const text = toEnDigits(value).trim().replace("٫", ".");
  return /^\d+(?:\.\d{1,3})?$/.test(text) ? Number(text) : NaN;
}
function diff(expected: number, actual: number) {
  const delta = Math.round((actual - expected) * 1000) / 1000;
  return !Number.isFinite(delta) ? "—" : delta ? (delta > 0 ? "اضافه " : "کسری ") + qty(Math.abs(delta)) : "مطابق";
}

export function IntakePanel({ warehouse, manager = false }: { warehouse: IntakeVoucher["warehouse"]; manager?: boolean }) {
  const raw = warehouse === "raw";
  const me = useMeQuery();
  const allowed = me.data?.roles.includes(manager ? "management" : raw ? "production" : "depot") ?? false;
  const query = useQuery({ queryKey: queryKeys.stock.intake(warehouse), enabled: allowed, queryFn: () => apiFetch<{ items: IntakeVoucher[] }>(`/api/stock/intake?warehouse=${warehouse}`) });
  const [tab, setTab] = useState<Variant>(manager ? "issues" : "queue");
  const [search, setSearch] = useState("");
  const [origin, setOrigin] = useState("");
  const [archive, setArchive] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<DisplayRow | null>(null);
  const rows = (query.data?.items ?? []).flatMap<DisplayRow>((voucher) => {
    const q = normalizeInvoiceSearch(search);
    const validSource = !origin || (origin === "agency" ? voucher.source === "buy" : voucher.source !== "buy");
    const searchValues = [voucher.id, voucher.document, voucher.reference, ...(manager && raw ? [] : voucher.lines.map((line) => line.name))];
    if (!validSource || !searchValues.some((value) => normalizeInvoiceSearch(value).includes(q))) return [];
    if (tab === "receipts") return voucher.receipts.map((receipt) => ({ key: receipt.id, voucher, receipt }));
    if (manager && raw) return voucher.issues.filter(({ status }) => status === "pending").map((issue) => ({ key: issue.id, voucher, issue }));
    if (tab === "issues") return voucher.issues.filter((issue) => ["returned", "resolved"].includes(issue.status) === archive).map((issue) => ({ key: issue.id, voucher, issue }));
    return voucher.closed || ["pending", "approved"].includes(voucher.issues[0]?.status ?? "")
      ? [] : [{ key: voucher.source + voucher.id, voucher }];
  });
  const pageCount = Math.max(1, Math.ceil(rows.length / 10));
  const currentPage = Math.min(page, pageCount);
  const title = raw ? manager ? "مغایرت ورود مواد اولیه" : "ورود مواد اولیه" : manager ? "مغایرت‌های دپو" : "میز کار انبار دپو";
  const columns: Column<DisplayRow>[] = [
    { key: "id", header: raw ? tab === "receipts" ? "شماره رسید" : "شماره خرید" : "حواله", render: ({ voucher, receipt }) => <bdi>{toFaDigits(receipt?.id ?? voucher.document)}</bdi> },
    ...(raw ? [{ key: "reference", header: "شماره حواله", render: ({ voucher }: DisplayRow) => <bdi>{toFaDigits("H-" + voucher.document)}</bdi> }] : []),
    { key: "party", header: raw ? "تأمین‌کننده" : "مبدأ", render: ({ voucher }) => voucher.party },
    { key: "items", header: manager && raw ? "اقلام" : tab === "issues" ? "خلاصه مغایرت" : raw ? "اقلام" : "اقلام حواله",
      render: ({ issue, receipt, voucher }) => manager && raw ? toFaDigits(voucher.lines.filter((line) => line.remaining > 0).length) + " قلم"
        : issue ? <><b>{issue.category}</b><small className="depot-secondary">{issue.note}</small></> : toFaDigits(receipt?.lines.length ?? voucher.lines.length) + " قلم" },
    ...(!raw || tab === "receipts" ? [{ key: "date", header: tab === "queue" ? "تاریخ ارسال" : "تاریخ ثبت", render: ({ voucher, issue, receipt }: DisplayRow) => date(issue?.at ?? receipt?.at ?? voucher.at) }] : []),
    ...(tab !== "receipts" ? [{ key: "state", header: "وضعیت", render: ({ issue, voucher }: DisplayRow) =>
      manager && raw ? <span className="pill">مغایرت ارجاع‌شده</span>
        : issue ? states[issue.status] : voucher.receipts.length ? "در انتظار مانده تحویل" : "در انتظار بررسی" }] : []),
    { key: "action", header: "اقدام", render: (row) => <Button size="sm" variant={manager && raw ? "primary" : "ghost"} onClick={() => setSelected(row)}>
      {row.receipt ? "جزئیات" : !row.issue ? "بررسی حواله" : manager && row.issue.status === "pending" ? raw ? "بررسی مغایرت" : "بررسی و تصمیم" :
        !manager && row.issue.status === "approved" ? raw ? "ثبت ورود مجاز" : "تکمیل ورود" : "مشاهده"}
    </Button> },
  ];

  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!allowed) return <ErrorState message="دسترسی به دریافت این انبار را ندارید." />;
  return <div className={manager ? "manager-stock-review manager-intake" : undefined} data-warehouse={warehouse}
    style={manager ? undefined : { display: "contents" }}>
    {manager ? <div className="page-head"><h1 id={raw ? "raw-title" : undefined}>{title}</h1></div> : <PageHeader title={title} icon="inbox">
      {!raw && !manager ? <Link href="/stock#out" className="btn">درخواست‌های خروج</Link> : null}
    </PageHeader>}
    <Card className={manager && !raw ? "depot-board manager-discrepancies" : undefined}>
      {!manager ? <div className="toolbar" role="group" aria-label="دریافت کالا">
        {([["queue", raw ? "در انتظار بررسی" : "درخواست‌ها"], ["issues", "مغایرت‌ها"], ...(raw ? [["receipts", "رسیدهای ثبت‌شده"]] : [])] as [Variant, string][]).map(([key, label]) =>
          <Button key={key} aria-pressed={tab === key} variant={tab === key ? "primary" : "ghost"} onClick={() => { setTab(key); setPage(1); }}>{label}</Button>)}
      </div> : null}
      <div className={manager ? raw ? "production-tools" : "ld-bar" : "toolbar panel-filter-bar"}>
        <input type="search" id={manager ? raw ? "raw-search" : "dep-query" : undefined} className="input"
          aria-label={raw ? "شماره خرید یا حواله" : manager ? "جست‌وجوی حواله" : "شماره حواله یا نام کالا"} placeholder={raw ? "شماره خرید یا حواله" : "شماره حواله یا نام کالا"}
          value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        {!raw ? <select className="select" id={manager ? "dep-origin" : undefined} aria-label="مبدأ" value={origin} onChange={(event) => { setOrigin(event.target.value); setPage(1); }}>
          <option value="">همه مبدأها</option><option value="production">تولید</option><option value="agency">نمایندگی</option>
        </select> : null}
        {tab === "issues" && !(manager && raw) ? <select className="select" id={manager ? "dep-archive" : undefined} aria-label="وضعیت مغایرت" value={archive ? "closed" : "open"}
          onChange={(event) => { setArchive(event.target.value === "closed"); setPage(1); }}><option value="open">باز</option><option value="closed">تعیین‌تکلیف‌شده</option></select> : null}
        <Button variant="ghost" onClick={() => { setSearch(""); setOrigin(""); setArchive(false); setPage(1); }}>پاک کردن فیلترها</Button>
      </div>
      {query.isLoading ? <LoadingState label="بارگذاری حواله‌ها…" /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : <DataTable caption={title} rows={rows.slice((currentPage - 1) * 10, currentPage * 10)} rowKey={(row) => row.key} columns={columns}
          className={manager ? raw ? "production-table" : "discrepancy-grid" : undefined}
          empty={manager && raw ? "رکوردی پیدا نشد." : tab === "issues" ? "مغایرتی برای نمایش وجود ندارد." : "حواله‌ای برای تحویل وجود ندارد."} />}
      {pageCount > 1 ? <div className="toolbar"><Button size="sm" variant="ghost" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>قبلی</Button>
        <span>{toFaDigits(currentPage)} از {toFaDigits(pageCount)}</span><Button size="sm" variant="ghost" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>بعدی</Button></div> : null}
    </Card>
    {selected ? <IntakeDialog row={selected} manager={manager} onClose={() => setSelected(null)}
      onSaved={(voucher) => { if (!manager && voucher.issues[0]?.status === "pending") setTab("issues"); setSelected(null); }} /> : null}
  </div>;
}

function IntakeDialog({ row, manager, onClose, onSaved }: { row: DisplayRow; manager: boolean; onClose: () => void; onSaved: (record: IntakeVoucher) => void }) {
  const { voucher, issue, receipt } = row;
  const raw = voucher.warehouse === "raw";
  const inspect = !manager && !issue && !receipt;
  const decide = manager && issue?.status === "pending";
  const receive = !manager && issue?.status === "approved";
  const locations = useDepotLocations(!raw && (inspect || receive));
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: IntakeCommand) => apiFetch<IntakeVoucher>("/api/stock/intake", { method: "POST", json: input }),
    onSuccess: (result) => {
      invalidateInventory(client);
      for (const key of [queryKeys.buys.all, queryKeys.jobs.all, queryKeys.orders.all]) void client.invalidateQueries({ queryKey: key });
      onSaved(result);
    },
  });
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [match, setMatch] = useState<Record<string, ReportedLine["match"]>>({});
  const [places, setPlaces] = useState<Record<string, string>>({});
  const [category, setCategory] = useState<(typeof intakeCategories)[number] | "">("");
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState<keyof typeof decisions | "">("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [readingPhoto, setReadingPhoto] = useState(false);
  const lines = voucher.lines.filter((line) => {
    if (issue) return issue.lines.some((entry) => entry.lineId === line.id);
    if (receipt) return receipt.lines.some((entry) => entry.lineId === line.id);
    return line.remaining > 0;
  });
  const amountsDiff = lines.some((line) => Number.isFinite(inputQty(amounts[line.id] ?? "")) && inputQty(amounts[line.id] ?? "") !== line.remaining);
  const needsReport = inspect && (Boolean(category) || amountsDiff || Object.values(match).some((value) => value !== "yes"));
  const acceptance = decision === "keep" || decision === "close";
  const command = { warehouse: voucher.warehouse, source: voucher.source, id: voucher.id, version: voucher.version };
  const options = locations.data?.items.filter((location) => !location.disabled) ?? [];
  const columns: Column<IntakeVoucher["lines"][number]>[] = [
    { key: "item", header: raw ? "ماده اولیه" : "کالا و مشخصات", render: (line) => <>{line.name}{line.specs ? <small>{line.specs}</small> : null}</> },
    { key: "unit", header: "واحد", render: (line) => line.unit || "—" },
    { key: "expected", header: manager && !raw ? "مورد انتظار در این نوبت" : "مقدار حواله",
      render: (line) => qty(issue?.lines.find((entry) => entry.lineId === line.id)?.expected ?? line.remaining) },
    { key: "actual", header: raw ? "مقدار رسیده" : manager ? "دریافتی واقعی" : "مقدار دریافتی", render: (line) => inspect
      ? <input className="input" required inputMode="decimal" aria-label={"مقدار دریافتی " + line.name} value={amounts[line.id] ?? ""} onChange={(event) => setAmounts((old) => ({ ...old, [line.id]: event.target.value }))} />
      : qty(receipt?.lines.find((entry) => entry.lineId === line.id)?.qty ?? issue?.lines.find((entry) => entry.lineId === line.id)?.qty ?? 0) },
    ...(raw && inspect ? [{ key: "match", header: "مطابقت نوع و واحد", render: (line: IntakeVoucher["lines"][number]) =>
      <select className="select" aria-label={"مطابقت " + line.name} value={match[line.id] ?? "yes"} onChange={(event) => setMatch((old) => ({ ...old, [line.id]: event.target.value as ReportedLine["match"] }))}>
        <option value="yes">مطابق حواله</option><option value="item">نوع متفاوت</option><option value="unit">واحد متفاوت</option></select> }] : []),
    { key: "diff", header: "اختلاف", render: (line) => {
      const reported = issue?.lines.find((entry) => entry.lineId === line.id);
      return diff(reported?.expected ?? line.remaining, inspect ? inputQty(amounts[line.id] ?? "") : reported?.qty ?? line.received);
    } },
    ...(!raw && (inspect || receive) ? [{
      key: "place", header: "جایگاه انبار", render: (line: IntakeVoucher["lines"][number]) => <select className="select"
        required={!needsReport && (inspect ? inputQty(amounts[line.id] ?? "") > 0 : (issue?.allowed.find((entry) => entry.lineId === line.id)?.qty ?? 0) > 0)}
        aria-label={"جایگاه " + line.name} value={places[line.id] ?? ""} onChange={(event) => setPlaces((old) => ({ ...old, [line.id]: event.target.value }))}>
        <option value="">{options.length ? "انتخاب جایگاه" : "ابتدا جایگاه تعریف کنید"}</option>
        {options.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>,
    }] : []),
    ...(raw && decide && acceptance ? [{
      key: "allowed", header: "مقدار مجاز ورود", render: (line: IntakeVoucher["lines"][number]) => <input
        className="input" required inputMode="decimal" aria-label={"مقدار مجاز " + line.name} value={amounts[line.id] ?? "۰"}
        onChange={(event) => setAmounts((old) => ({ ...old, [line.id]: event.target.value }))} />,
    }] : []),
  ];
  return <Dialog open size="lg" title={receipt ? "جزئیات رسید" : manager && !raw ? "بررسی حواله " + toFaDigits(voucher.document)
    : issue ? "بررسی مغایرت" : "بررسی حواله"} onClose={() => { if (!save.isPending) onClose(); }}>
    <form className={manager ? "stack gap-4 manager-stock-review" : "stack gap-4"} onSubmit={async (event) => {
      event.preventDefault();
      if (inspect) {
        let attachment: string | undefined;
        if (raw && needsReport && photo) {
          setReadingPhoto(true);
          try {
            attachment = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(photo);
            });
          } catch {
            setPhotoError("خواندن عکس انجام نشد.");
            return;
          } finally {
            setReadingPhoto(false);
          }
        }
        save.mutate({ ...command, action: "inspect", category: category || null, note, photo: attachment, lines: lines.map((line) => ({
          lineId: line.id, qty: inputQty(amounts[line.id] ?? ""), match: match[line.id] ?? "yes", locationId: places[line.id] || null,
        })) });
      }
      else if (decide && decision) save.mutate({ ...command, action: "decide", issueId: issue.id, decision, note, allowed: raw && acceptance
        ? lines.map((line) => ({ lineId: line.id, qty: inputQty(amounts[line.id] ?? "۰") })) : [] });
      else if (receive) save.mutate({ ...command, action: "receive", issueId: issue.id, places });
    }}>
      {manager && !raw && issue ? <div className="depot-review-meta">
        <div><small>مبدأ محموله</small><strong>{voucher.party}</strong></div>
        {voucher.reference && voucher.reference !== voucher.document && <div><small>مرجع مرتبط</small><strong><bdi>{voucher.reference}</bdi></strong></div>}
        <div><small>وضعیت</small><strong>{states[issue.status]}</strong></div>
      </div> : <p>حواله <bdi>{toFaDigits(voucher.document)}</bdi> · {voucher.party}</p>}
      {issue ? <><h3 className="h3">مقایسه اقلام دریافتی</h3><p>{issue.category} · {issue.note}</p>{issue.decisionNote ? <p>توضیح تصمیم · {issue.decisionNote}</p> : null}</> : null}
      {issue?.hasPhoto ? <Image unoptimized width={600} height={400} style={{ width: "auto", maxWidth: "100%", height: "auto", maxHeight: 300 }}
        alt="عکس مغایرت محموله" src={"/api/stock/intake?photo=" + encodeURIComponent(issue.id)} /> : null}
      <DataTable caption="اقلام حواله" columns={columns} rows={lines} rowKey={(line) => line.id} />
      {!raw && (inspect || receive) && !options.length ? <Link href="/stock/locations" className="link">تنظیمات دپو</Link> : null}
      {inspect && !raw ? <label className="field">نوع مغایرت<select className="select" value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
        <option value="">مطابق</option>{intakeCategories.map((name) => <option key={name}>{name}</option>)}</select></label> : null}
      {decide && raw ? <label className="field">تصمیم<select className="select" name="decision" required value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)}>
        <option value="">انتخاب کنید</option>{Object.entries(decisions).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
        : decide ? <fieldset className="depot-decision">
          <legend>با این محموله چه کار کنیم؟</legend>
          {(Object.keys(depotDecisions) as (keyof typeof depotDecisions)[]).map((key) => <label key={key}>
            <input type="radio" name="dep-decision" value={key} required checked={decision === key} onChange={() => setDecision(key)} />
            <span><strong>{depotDecisions[key]}</strong><small>{depotDecisionHelp[key]}</small></span>
          </label>)}
        </fieldset> : null}
      {needsReport || (decide && raw) ? <label className="field">{decide ? "توضیح تصمیم" : "توضیح مغایرت"}
        <textarea className="textarea" required={needsReport || raw} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label> : null}
      {raw && needsReport ? <details><summary>پیوست عکس (اختیاری)</summary>
        <input type="file" name="photo" accept={inspectionImageTypes.join(",")} aria-label="پیوست عکس" onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          const invalid = file && (file.size > inspectionImageLimit || !inspectionImageTypes.some((type) => type === file.type));
          setPhoto(invalid ? null : file);
          setPhotoError(invalid ? inspectionImageError : "");
          if (invalid) event.target.value = "";
        }} />
        {photoError ? <p className="field-error" role="alert">{photoError}</p> : null}
      </details> : null}
      {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
      <div className="toolbar">
        {inspect || decide || receive ? <Button type="submit" isLoading={save.isPending || readingPhoto}
          disabled={Boolean(decide && (!decision || (raw && !note.trim())))}>
          {decide ? raw ? "ثبت تصمیم مدیریت" : "ثبت تصمیم" : needsReport ? "ارسال برای بررسی مدیریت" : "تأیید و ثبت ورود"}</Button> : null}
        <Button variant="ghost" onClick={onClose}>{inspect || decide || receive ? "انصراف" : "بستن"}</Button>
      </div>
    </form>
  </Dialog>;
}
