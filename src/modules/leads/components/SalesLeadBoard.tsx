"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { Icon } from "@components/ui/Icon";
import { ErrorState, LoadingState } from "@components/feedback";
import { apiFetch } from "@core/api";
import { addDays, formatJalaliIso, instantToJalali, JALALI_MONTHS, parseJalali } from "@core/calendar";
import { formatPhoneFa, normalizePhone, toEnDigits, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import type { getLeadBoard } from "../services/board.service";
import { LEAD_SOURCES } from "../constants/lists";
import { LEAD_STAGES } from "../constants/STAGE";
import { LeadBoard } from "./LeadBoard";
import { SalesLeadBulkIntake, SalesLeadIntake } from "./SalesLeadIntake";
import { SalesLeadDialog } from "./SalesLeadDialog";
import { SalesLeadFollowup } from "./SalesLeadFollowup";
import "@/styles/globalCss/sales-leads.css";

const endpoint = "/api/leads/board";
const lines = [["prod", "محصولات تولیدی"], ["agency", "محصولات نمایندگی"]] as const;
const stages = LEAD_STAGES.filter(({ key }) => key !== "won");
const descriptions = {
  raw: "فقط شماره داریم؛ هنوز نمی‌دانیم کیست، چه می‌خواهد یا اصلاً فرصت خرید هست یا نه",
  opp: "می‌دانیم کیست و نیاز خرید دارد؛ مخاطب‌ها، محصول و متراژ مشخص است",
  pf: "پیش‌فاکتور صادر شده؛ مشتری هنوز قطعی نکرده",
  lost: "خرید نکرد یا فرصت نبود",
};
const events: Record<string, string[]> = {
  new: ["پیگیری باید از ابتدا شروع شود"], retry: ["پاسخ نداد", "مشغول بود", "درخواست تماس دوباره"],
  talk: ["گفت‌وگو انجام شد", "اطلاعات اولیه دریافت شد", "گفت‌وگو ادامه دارد"],
  sample: ["کاتالوگ یا نمونه درخواست شد", "کاتالوگ یا نمونه ارسال شد"],
  visit: ["بازدید یا جلسه هماهنگ شد", "جلسه برگزار شد"], ready: ["پیش‌فاکتور درخواست شد", "متراژ و نیاز مشخص شد"],
};
const horizons = [[0, "همان روز"], [1, "۱ روز"], [2, "۲ روز"], [3, "۳ روز"], [7, "۷ روز"]] as const;
const headers = ["سرنخ", "وضعیت تماس", "آخرین نتیجه", "اقدام بعدی", "عملیات"];
const normalize = (text: string) => toEnDigits(text).toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, "");
const noFilters = { q: "", source: "", agent: "", near: false };
type Stage = keyof typeof descriptions;
type Board = Awaited<ReturnType<typeof getLeadBoard>>;
type Lead = Board["records"][number];
type Modal = { type: "new" | "bulk" | "columns" } | { type: "detail" | "follow" | "move"; id: string; suggested?: string };
const phoneOf = (row: Lead) => normalizePhone(row.panel?.account?.phones[0]?.number ?? row.panel?.account?.contacts[0]?.phone);
const nameOf = (row: Lead) => row.panel?.account?.name || formatPhoneFa(phoneOf(row)) || "سرنخ بدون نام";

function dayLabel(value: string) {
  const date = parseJalali(value);
  return date ? `${toFaDigits(date.jd)} ${JALALI_MONTHS[date.jm - 1]}` : "—";
}

export function LeadWorkspace() {
  const me = useMeQuery();
  if (me.isPending) return <LoadingState label="بارگذاری نشست…" />;
  if (me.data && (me.data.roles[0] === "sales" || me.data.roles[0] === "salesManager")) {
    const flags = new Set(me.data.permissions);
    return <SalesLeadBoard me={{ id: me.data.id, name: me.data.name }} team={me.data.roles[0] === "salesManager"} canEdit={flags.has("leads.edit")}
      canCreate={flags.has("leads.create")} canImport={flags.has("leads.import")}
      canConvert={flags.has("leads.edit") && flags.has("customers.edit")}
      canQuote={flags.has("orders.create") && (me.data.panelFeatures?.includes("quoteCreate") ?? true)} />;
  }
  return <div className="container-app py-8 flex flex-col gap-6"><LeadBoard /></div>;
}

function SalesLeadBoard({ me, team, canEdit, canCreate, canImport, canConvert, canQuote }: {
  me: { id: string; name: string }; canEdit: boolean; canCreate: boolean; canImport: boolean;
  canConvert: boolean; canQuote: boolean; team: boolean;
}) {
  const query = useQuery<Board>({ queryKey: [...queryKeys.leads.board(), "sales"],
    queryFn: () => apiFetch(endpoint + "?view=sales") });
  const [now] = useState(() => instantToJalali(Date.now()));
  const [line, setLine] = useState<"prod" | "agency">("prod");
  const [stage, setStage] = useState<Stage>("raw");
  const [view, setView] = useState<"board" | "list">("board");
  const [mobile, setMobile] = useState(0);
  const [filters, setFilters] = useState(noFilters);
  const [days, setDays] = useState(2);
  const [showFilters, setShowFilters] = useState(false);
  const [modal, setModal] = useState<Modal | null>(null);
  const [status, setStatus] = useState("");
  const updateFilters = (patch: Partial<typeof noFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const rows = query.data?.records ?? [];
  const inLine = rows.filter((row) => row.panel?.line === line);
  const today = formatJalaliIso(now);
  const horizon = formatJalaliIso(addDays(now, days));
  const needle = normalize(filters.q);
  const hasFilters = Boolean(needle || filters.source || filters.agent || filters.near);
  const due = (row: Lead) => row.panel?.nextAt ?? "";
  const rank = (row: Lead) => !due(row) ? 3 : due(row) < today ? 0 : due(row) === today ? 1 : 2;
  const matching = inLine.filter((row) => row.panel?.stage === stage)
    .filter((row) => !needle || [nameOf(row), phoneOf(row), row.panel?.orderNumber ?? "",
      ...(row.panel?.account?.contacts ?? []).flatMap((contact) => [contact.name, contact.phone])].some((value) => normalize(value).includes(needle)))
    .filter((row) => (!filters.agent || row.panel?.ownerId === filters.agent) && (!filters.source || row.panel?.source === filters.source)
      && (!filters.near || Boolean(due(row) && due(row) <= horizon)))
    .sort((first, second) => rank(first) - rank(second) || due(first).localeCompare(due(second))
      || (second.panel?.updated ?? 0) - (first.panel?.updated ?? 0));
  const columns = (query.data?.columns ?? []).filter((column) => column.stage === stage);
  const visibleMobile = Math.min(mobile, Math.max(0, columns.length - 1));
  const movable = canEdit && view === "board" && (stage === "raw" || stage === "opp");
  const groups = columns.map((column) => ({ column, cards: matching.filter((row) => row.column === column.key) }));
  const selected = modal && "id" in modal ? rows.find((row) => row.id === modal.id) : undefined;
  const clear = () => setFilters(noFilters);
  const close = () => setModal(null);
  const showNewLeads = (newLine: typeof line) => {
    setLine(newLine);
    setStage("raw");
    setMobile(0);
    clear();
  };
  const call = (row: Lead) => phoneOf(row) ? <a className="btn subtle lead-call"
    href={"tel:" + phoneOf(row)} aria-label={"تماس با " + nameOf(row)}><Icon name="phone" /></a> : null;
  const follow = (row: Lead) => canEdit ? <button className="btn subtle" type="button" data-follow={row.id}
    onClick={() => setModal({ type: "follow", id: row.id })}>ثبت پیگیری</button> : null;
  const detail = (row: Lead) => <button className="lead-name" type="button" data-detail={row.id}
    onClick={() => setModal({ type: "detail", id: row.id })}>{nameOf(row)}</button>;
  const next = (row: Lead) => due(row) ? <>
    <span>{row.panel?.nextAction || "پیگیری"} · {dayLabel(due(row))}{row.panel?.nextTime ? "، " + toFaDigits(row.panel.nextTime) : ""}</span>
    {rank(row) === 0 ? <span className="pill amber">عقب‌افتاده</span> : null}
  </> : <span className="muted">اقدام بعدی تعیین نشده</span>;
  const card = (row: Lead) => <article className="lead-card" key={row.id} draggable={movable}
    data-drag-lead={movable ? row.id : undefined} onDragStart={(event) => {
      if (!movable) return;
      event.dataTransfer.setData("text/plain", row.id);
      event.currentTarget.classList.add("lead-dragging");
    }} onDragEnd={(event) => event.currentTarget.classList.remove("lead-dragging")}>
    <div className="lead-card-head">{detail(row)}<div className="lead-actions">{call(row)}
      {movable ? <button className="btn subtle" type="button" data-move={row.id} aria-label="جابه‌جایی کارت"
        onClick={() => setModal({ type: "move", id: row.id })}>↔</button> : null}
    </div></div>
    <div className="lead-next">{next(row)}</div>
    <div className="lead-card-foot"><span className="muted">{row.lastResult || "هنوز پیگیری نشده"}
      {row.lastAt ? " · " + dayLabel(formatJalaliIso(instantToJalali(row.lastAt))) : ""}</span>{follow(row)}</div>
  </article>;

  return <div className="sales-leads" data-section="leads">
    <div className="page-head"><div className="title-group"><h1>سرنخ‌ها و پیگیری‌ها</h1></div>
      <div className="lead-actions">
        {canImport ? <button className="btn subtle" type="button" data-action="bulk" onClick={() => setModal({ type: "bulk" })}>ورود گروهی شماره‌ها</button> : null}
        {canCreate ? <button className="btn primary" type="button" data-action="new" onClick={() => setModal({ type: "new" })}>{"\uFF0B سرنخ جدید"}</button> : null}
      </div>
    </div>
    <section className="card lead-tools">
      <div className="lead-filters">
        <div className="lead-lines" id="lead-lines">{lines.map(([key, label]) => <button className="btn subtle" key={key}
          type="button" data-line={key} aria-pressed={line === key} onClick={() => setLine(key)}>
          {label} {toFaDigits(rows.filter((row) => row.panel?.line === key).length)}
        </button>)}</div>
        <input type="search" id="lead-search" aria-label="جست‌وجوی سرنخ" placeholder="نام، شماره تماس یا پیش‌فاکتور"
          value={filters.q} onChange={(event) => updateFilters({ q: event.target.value })} />
        <div className="lead-views" aria-label="نمای سرنخ‌ها">
          <button className="btn subtle" type="button" data-view="board" aria-label="کانبان" aria-pressed={view === "board"} onClick={() => setView("board")}><Icon name="grid" /></button>
          <button className="btn subtle" type="button" data-view="list" aria-label="فهرست" aria-pressed={view === "list"} onClick={() => setView("list")}><Icon name="list" /></button>
        </div>
        <button className="btn subtle" type="button" data-action="clear" onClick={clear}>پاک کردن فیلترها</button>
        <button className="btn subtle" type="button" data-action="filter" aria-expanded={showFilters} aria-controls="lead-settings"
          onClick={() => setShowFilters((open) => !open)}><Icon name="gear" /> فیلتر و تنظیمات</button>
      </div>
      <nav id="lead-stages" aria-label="مسیر فروش">{stages.map(({ key, label }) => <button type="button" key={key} className="btn subtle"
        data-stage={key} aria-pressed={stage === key} onClick={() => { setStage(key as Stage); setMobile(0); }}>
        {label} <span className="pill">{toFaDigits(inLine.filter((row) => row.panel?.stage === key).length)}</span>
      </button>)}</nav>
      <p className="muted" id="lead-stage-desc">{descriptions[stage]}</p>
      <div className="lead-settings" id="lead-settings" hidden={!showFilters}>
        <div className="lead-settings-row">
          <label><input type="checkbox" name="near" checked={filters.near}
            onChange={(event) => updateFilters({ near: event.target.checked })} /> فقط پیگیری‌های نزدیک</label>
          <div className="lead-views">{horizons.map(([count, label]) => <button type="button" key={count} className="btn subtle"
            data-days={count} aria-pressed={days === count} onClick={() => setDays(count)}>{label}</button>)}</div>
        </div>
        <div className="lead-settings-row">
          <label className="field">کارشناس<select name="agent" value={filters.agent} onChange={(event) => updateFilters({ agent: event.target.value })}>
            <option value="">همهٔ کارشناس‌های در دسترس</option>{(team ? query.data?.owners ?? [] : [me]).map(({ id, name }) =>
              <option key={id} value={id}>{name}</option>)}</select></label>
          <label className="field">منبع<select name="source" value={filters.source} onChange={(event) => updateFilters({ source: event.target.value })}>
            <option value="">همه منابع</option>{(query.data?.sources ?? LEAD_SOURCES).map((value) => <option key={value}>{value}</option>)}</select></label>
          {canEdit ? <button className="btn subtle" type="button" data-action="columns" onClick={() => setModal({ type: "columns" })}><Icon name="gear" /> تنظیم ستون‌های بورد</button> : null}
        </div>
      </div>
    </section>
    <div id="lead-move-status" className="muted" role="status">{status}</div>
    <div id="lead-results">
      {query.isPending ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : !matching.length && hasFilters ? <div className="card lead-empty">در این مرحله موردی با فیلترهای فعلی پیدا نشد.{" "}
          <button className="btn subtle" type="button" data-action="clear" onClick={clear}>پاک کردن فیلترها</button></div>
        : view === "list" ? matching.length ? <div className="card"><table className="data-table">
          <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{matching.map((row) => <tr key={row.id}>
            <td data-label={headers[0]}>{detail(row)}</td>
            <td data-label={headers[1]}>{columns.find((column) => column.key === row.column)?.label ?? "—"}</td>
            <td data-label={headers[2]}>{row.lastResult || "—"}</td>
            <td data-label={headers[3]}>{next(row)}</td>
            <td data-label={headers[4]}><div className="lead-actions">{call(row)}{follow(row)}</div></td>
          </tr>)}</tbody>
        </table></div> : <p className="lead-empty">در این مرحله موردی نیست.</p>
        : stage === "lost" ? matching.length ? <div className="lead-other">{matching.map(card)}</div> : <p className="lead-empty">در این مرحله موردی نیست.</p>
        : <>
          <label className="lead-mobile">وضعیت تماس<select id="lead-mobile" value={visibleMobile} onChange={(event) => setMobile(Number(event.target.value))}>
            {groups.map(({ column, cards }, index) => <option key={column.key} value={index}>{column.label} · {toFaDigits(cards.length)}</option>)}
          </select></label>
          <div className="lead-board" style={{ "--lead-columns": columns.length || 1 } as CSSProperties}>
            {groups.map(({ column, cards }, index) => <section key={column.key} className={visibleMobile === index ? "lead-column is-mobile" : "lead-column"}
              data-column={column.key} onDragOver={(event) => {
                if (!movable) return;
                event.preventDefault();
                event.currentTarget.classList.add("lead-drop-target");
              }} onDragLeave={(event) => event.currentTarget.classList.remove("lead-drop-target")} onDrop={(event) => {
                if (!movable) return;
                event.preventDefault();
                event.currentTarget.classList.remove("lead-drop-target");
                const id = event.dataTransfer.getData("text/plain");
                if (matching.some((row) => row.id === id && row.column !== column.key)) setModal({ type: "move", id, suggested: column.key });
              }}>
              <h2><span className={"lead-dot dot-" + index} />{column.label} <span className="pill">{toFaDigits(cards.length)}</span></h2>
              {cards.length ? cards.map(card) : <p className="lead-empty">موردی نیست</p>}
            </section>)}
          </div>
        </>}
    </div>
    {modal?.type === "new" ? <SalesLeadIntake initialLine={line} sources={query.data?.sources ?? LEAD_SOURCES}
      roles={query.data?.contactRoles ?? []} onClose={close} onCreated={(newLine) => {
        showNewLeads(newLine);
        close();
      }} /> : null}
    {modal?.type === "bulk" ? <SalesLeadBulkIntake initialLine={line} sources={query.data?.sources ?? LEAD_SOURCES}
      onClose={close} onImported={showNewLeads} /> : null}
    {modal?.type === "detail" && selected ? <SalesLeadDialog id={modal.id} next={next(selected)} canEdit={canEdit}
      canConvert={canConvert} canQuote={canQuote} onClose={close} onFollowup={() => setModal({ type: "follow", id: modal.id })}
      onMoved={(destination) => { setStage(destination); setMobile(0); close(); }} /> : null}
    {modal?.type === "follow" && selected?.panel ? <SalesLeadFollowup id={selected.id} stage={selected.panel.stage}
      name={nameOf(selected)} phone={phoneOf(selected)} initialNote={selected.panel.note}
      lastAt={selected.lastAt} lastResult={selected.lastResult} lastNote={selected.lastNote} onClose={close} /> : null}
    {modal?.type === "columns" ? <LeadColumnDialog stage={stage === "opp" ? "opp" : "raw"}
      columns={(query.data?.columns ?? []).filter((column) => column.stage === (stage === "opp" ? "opp" : "raw"))} close={close} /> : null}
    {modal?.type === "move" && selected && (stage === "raw" || stage === "opp") ? <LeadColumnDialog
      stage={stage} columns={columns} selected={selected} suggested={modal.suggested}
      close={close} moved={(column) => { setMobile(columns.findIndex(({ key }) => key === column.key)); setStatus(`کارت به ستون «${column.label}» منتقل شد.`); }} /> : null}
  </div>;
}

function LeadColumnDialog({ stage, columns, selected, suggested, close, moved }: {
  stage: "raw" | "opp"; columns: Board["columns"]; selected?: Lead; suggested?: string;
  close: () => void; moved?: (column: Board["columns"][number]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const client = useQueryClient();
  const options = columns.filter((column) => column.key !== selected?.column)
    .flatMap((column) => [...(events[column.key] ?? []), "سایر · " + column.label].map((event) => ({ column, event })));
  const save = useMutation({
    mutationFn: ({ payload, method }: { payload: unknown; method: string; destination?: Board["columns"][number] }) => apiFetch(endpoint, { method, json: payload }),
    onSuccess: async (_, { destination }) => {
      await client.invalidateQueries({ queryKey: queryKeys.leads.all });
      if (destination) moved?.(destination);
      close();
    },
    onError: (failure) => setError(failure.message),
  });
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  let body: ReactNode = <div className="lead-form-grid">{columns.map((column, index) => <label className="field" key={column.key}>
    ستون {toFaDigits(index + 1)}<input name={column.key} required maxLength={45} defaultValue={column.label} />
  </label>)}</div>;
  if (selected) body = <>
    <div className="dialog-context"><strong>{nameOf(selected)}</strong></div>
    {selected.lastAt ? <p className="lead-previous-call">{selected.lastResult} · {selected.lastNote}</p> : null}
    {suggested ? <p className="muted">ستون پیشنهادی: {columns.find((column) => column.key === suggested)?.label}</p> : null}
    <label className="field">چه اتفاقی افتاد؟<select name="event" required>
      <option value="">انتخاب کنید</option>{options.map(({ column, event }, index) =>
        <option value={index} key={column.key + event}>{event} ← {column.label}</option>)}
    </select></label>
    <label className="field">توضیح رویداد<textarea name="reason" rows={2} maxLength={1000} required /></label>
  </>;
  return <dialog id="details" className="lead-action-dialog" ref={dialog} aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className="dialog-head"><h2 id="dialog-title">{selected ? "ثبت رویداد جابه‌جایی" : "تنظیم ستون‌های بورد"}</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={close}>×</button></div>
    <form onSubmit={(event) => {
      event.preventDefault();
      if (save.isPending) return;
      const values = new FormData(event.currentTarget);
      const get = (name: string) => String(values.get(name) ?? "").trim();
      if (selected) {
        const option = get("event") ? options[Number(get("event"))] : undefined;
        const reason = get("reason");
        if (!option || !reason) { setError("رویداد و توضیح آن را وارد کنید."); return; }
        save.mutate({ method: "PATCH", destination: option.column, payload: { id: selected.id, stage, column: option.column.key,
          movement: { from: selected.column, revision: selected.panel?.updated ?? 0, event: option.event, reason } } });
        return;
      }
      const names = columns.map((column) => get(column.key));
      if (names.some((name) => !name) || new Set(names).size !== names.length) { setError("برای هر ستون یک نام متفاوت وارد کنید."); return; }
      save.mutate({ method: "PUT", payload: { stage, names } });
    }}>
      <div className="dialog-body">{body}<p className="hint error" data-error role="alert" hidden={!error}>{error}</p></div>
      <div className="dialog-actions"><button className="btn subtle" data-close type="button" onClick={close}>انصراف</button>
        <button className="btn primary" type="submit" disabled={save.isPending}>{selected ? "ثبت و انتقال" : "ذخیره تنظیمات"}</button></div>
    </form>
  </dialog>;
}
