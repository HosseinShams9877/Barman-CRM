"use client";

import { useState } from "react";
import { redirect, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@components/feedback";
import { JalaliDateInput } from "@components/shared";
import { PageHeader } from "@components/shared/PageHeader";
import { Button, Card, DataTable, Dialog, type Column } from "@components/ui";
import { instantToJalaliIso, parseJalaliIso } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { StockExitPanel } from "@modules/inventory/components/StockExitPanel";
import { useStockExits } from "@modules/inventory/hooks/useStockExits";
import type { StockExitRow } from "@modules/inventory/types/stock-exit.types";
import { useStageActionMutation } from "../hooks/useOrderMutations";
import type { StageAction } from "../schemas/order.schema";
import type { DepotQueueRow } from "../services/order.service";
import { OrdersList } from "./OrdersList";
import { TaskOrders } from "./TaskOrders";
import { ROLE_TASKS } from "@modules/home/constants/tasks";

const tabs = [["prep", "آماده‌سازی"], ["ready", "آماده تحویل"], ["archive", "آرشیو تحویل"]] as const;
type Tab = typeof tabs[number][0];
type Entry = { order: DepotQueueRow } | { manual: StockExitRow };
type Action = { mode: "prep" | "deliver" | "return"; order: DepotQueueRow } | { mode: "receipt"; entry: Entry };
const pageSize = 10;
const dateLabel = (at: number) => at ? toFaDigits(instantToJalaliIso(at)) : "—";

export function OrdersWorkspace() {
  const search = useSearchParams();
  const me = useMeQuery();
  const role = me.data?.roles[0];
  if (search.get("bucket") === "fulfillment") return <DepotQueue />;
  if (me.isPending) return <LoadingState label="بارگذاری نشست…" />;
  if (role === "management" || role === "sales") {
    if (!search.size) redirect("/invoices");
    const task = ROLE_TASKS[role].find(({ key }) => key === search.get("task"));
    if (task) return <TaskOrders key={task.key} task={task} role={role}
      canView={me.data?.permissions.includes("orders.view") ?? false}
      canCreate={me.data?.permissions.includes("orders.create") ?? false} />;
  }
  return <OrdersList />;
}

function DepotQueue() {
  const me = useMeQuery();
  const operator = me.data?.roles.includes("depot") ?? false;
  const viewer = (operator || me.data?.roles.includes("management")) && !!me.data?.permissions.includes("orders.view");
  const canAct = operator && !!me.data?.permissions.includes("orders.status.change");
  const queryKey = [...queryKeys.orders.all, "depot"] as const;
  const query = useQuery({ queryKey, enabled: viewer, queryFn: () => apiFetch<{ items: DepotQueueRow[] }>("/api/orders/depot") });
  const exits = useStockExits("depot", !!viewer && !!me.data?.permissions.includes("inventory.view"));
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>("prep");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action | null>(null);
  const [manual, setManual] = useState(false);
  const [notice, setNotice] = useState<DepotQueueRow | null>(null);
  const orders = query.data?.items ?? [];
  const prep = orders.filter((row) => row.stage === 10 && !row.receipt);
  const ready = orders.filter((row) => row.stage === 11 && !row.receipt);
  const archived = orders.filter((row) => row.receipt);
  const archive = tab === "archive";
  const needle = toEnDigits(search.trim()).toLowerCase();
  const start = parseJalaliIso(from);
  const end = parseJalaliIso(to);
  const archiveEntries: Entry[] = [
    ...archived.map((order) => ({ order })),
    ...(exits.data?.items ?? []).filter((row) => row.status === "delivered").map((row) => ({ manual: row })),
  ];
  const entryDate = (entry: Entry) => "order" in entry ? instantToJalaliIso(entry.order.receipt!.t) : entry.manual.exitDate ?? "";
  const rows = (archive ? archiveEntries : (tab === "prep" ? prep : ready).map((order) => ({ order })))
    .filter((entry) => {
      const custom = "manual" in entry;
      if (archive && kind && (kind === "manual") !== custom) return false;
      if (!custom && tab === "prep" && state && !!entry.order.inspection.length !== (state === "issue")) return false;
      if (archive && ((start && entryDate(entry) < start) || (end && entryDate(entry) > end))) return false;
      const target = custom ? [entry.manual.id, entry.manual.recipient, entry.manual.deliveredTo]
        : [entry.order.reference, entry.order.id, entry.order.customer, entry.order.receipt?.to];
      return target.some((value) => value && toEnDigits(value).toLowerCase().includes(needle));
    }).sort((a, b) => archive ? entryDate(b).localeCompare(entryDate(a))
      : "order" in a && "order" in b ? tab === "prep" ? a.order.queuedAt - b.order.queuedAt : b.order.readyAt - a.order.readyAt : 0);
  const columns: Column<Entry>[] = [
    { key: "id", header: archive ? "مرجع" : "شماره سفارش", render: (entry) => <bdi>{"manual" in entry ? entry.manual.id : entry.order.reference}</bdi> },
    { key: "customer", header: archive ? "گیرنده" : "مشتری", render: (entry) => "manual" in entry ? entry.manual.recipient : entry.order.customer },
    { key: "lines", header: archive ? "نوع تحویل" : "اقلام", render: (entry) => archive ? "manual" in entry ? "خروج دستی" : "سفارش مشتری"
      : "order" in entry ? toFaDigits(entry.order.lines.length) + " قلم" : "—" },
    { key: "date", header: archive ? "تاریخ تحویل" : tab === "prep" ? "تاریخ ورود به صف" : "تاریخ آماده‌سازی", render: (entry) =>
      archive ? toFaDigits(entryDate(entry)) : "order" in entry ? dateLabel(tab === "prep" ? entry.order.queuedAt : entry.order.readyAt) : "—" },
    { key: "status", header: archive ? "تحویل‌گیرنده" : "وضعیت", render: (entry) => "manual" in entry ? entry.manual.deliveredTo
      : archive ? entry.order.receipt?.to : tab === "ready" ? "آماده تحویل" : entry.order.inspection.length ? "دارای مغایرت" : "در انتظار آماده‌سازی" },
    { key: "actions", header: "اقدام", render: (entry) => archive ?
      <Button size="sm" variant="ghost" onClick={() => setAction({ mode: "receipt", entry })}>مشاهده رسید</Button>
      : canAct && "order" in entry ? <div className="toolbar">
        <Button size="sm" onClick={() => setAction({ mode: tab === "prep" ? "prep" : "deliver", order: entry.order })}>
          {tab === "prep" ? "بررسی و آماده‌سازی" : "ثبت تحویل"}
        </Button>
        {tab === "ready" ? <Button size="sm" variant="ghost" onClick={() => setAction({ mode: "return", order: entry.order })}>بازگشت به آماده‌سازی</Button> : null}
      </div> : null },
  ];
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!viewer) return <ErrorState message="دسترسی به آماده‌سازی و تحویل ندارید." />;
  return <>
    <PageHeader title="آماده‌سازی و تحویل" icon="truck" />
    <Card className="stack gap-4">
      <div className="seg-tabs" role="tablist" aria-label="آماده‌سازی و تحویل">
        {tabs.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key}
          onClick={() => { setTab(key); setPage(1); }}>{label}{key === "archive" ? "" : " (" + toFaDigits(key === "prep" ? prep.length : ready.length) + ")"}</button>)}
      </div>
      {notice && archive ? <div role="status">تحویل سفارش ثبت شد. <Button variant="ghost" size="sm"
        onClick={() => setAction({ mode: "receipt", entry: { order: archived.find((row) => row.id === notice.id) ?? notice } })}>مشاهده رسید</Button></div> : null}
      <div className="toolbar panel-filter-bar">
        <input className="input" type="search" aria-label="شماره مرجع یا گیرنده" placeholder="شماره مرجع یا گیرنده" value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        {tab === "prep" ? <select className="select" aria-label="وضعیت" value={state} onChange={(event) => { setState(event.target.value); setPage(1); }}>
          <option value="">همه</option><option value="wait">در انتظار آماده‌سازی</option><option value="issue">دارای مغایرت</option>
        </select> : null}
        {archive ? <>
          {operator ? <Button variant="ghost" onClick={() => setManual(true)}>درخواست‌های خروج دستی</Button> : null}
          <select className="select" aria-label="نوع تحویل" value={kind} onChange={(event) => { setKind(event.target.value); setPage(1); }}>
            <option value="">همه</option><option value="order">سفارش مشتری</option><option value="manual">خروج دستی</option>
          </select>
          <JalaliDateInput label="از تاریخ" value={from} onChange={(value) => { setFrom(value); setPage(1); }} />
          <JalaliDateInput label="تا تاریخ" value={to} onChange={(value) => { setTo(value); setPage(1); }} />
          {from || to ? <Button variant="ghost" onClick={() => { setFrom(""); setTo(""); }}>پاک کردن تاریخ</Button> : null}
        </> : null}
      </div>
      {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} />
        : <DataTable caption={tabs.find(([key]) => key === tab)?.[1] ?? ""} rows={rows.slice((page - 1) * pageSize, page * pageSize)}
          rowKey={(row) => "manual" in row ? row.manual.id : row.order.id} columns={columns} />}
      <div className="toolbar">
        <Button size="sm" variant="ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>قبلی</Button>
        <span>{toFaDigits(page)} از {toFaDigits(Math.max(1, Math.ceil(rows.length / pageSize)))}</span>
        <Button size="sm" variant="ghost" disabled={page * pageSize >= rows.length} onClick={() => setPage(page + 1)}>بعدی</Button>
      </div>
    </Card>
    {manual ? <Dialog open size="lg" title="درخواست‌های خروج دستی" onClose={() => setManual(false)}><StockExitPanel warehouse="depot" inline /></Dialog> : null}
    {action ? <DepotDialog action={action} onClose={() => setAction(null)} onSaved={(result) => {
      void client.invalidateQueries({ queryKey });
      if (result.delivered && action.mode !== "receipt") {
        setTab("archive");
        setNotice({ ...action.order, receipt: { ...result.delivered, note: "" } });
      } else if (action.mode === "prep" && result.stage === 11) setTab("ready");
      else if (action.mode === "return") setTab("prep");
      setPage(1);
      setAction(null);
    }} /> : null}
  </>;
}

function DepotDialog({ action, onClose, onSaved }: {
  action: Action;
  onClose: () => void;
  onSaved: (order: { stage: number; delivered: { t: number; to: string } | null }) => void;
}) {
  const entry = action.mode === "receipt" ? action.entry : { order: action.order };
  const order = "order" in entry ? entry.order : null;
  const manual = "manual" in entry ? entry.manual : null;
  const lines = order?.lines ?? manual?.lines ?? [];
  const [prepared, setPrepared] = useState<Record<string, { qty: string; matched: boolean; reason: string }>>(
    () => Object.fromEntries(order?.inspection.map((line) => [line.id, { ...line, qty: String(line.qty) }]) ?? []),
  );
  const [person, setPerson] = useState("");
  const [date, setDate] = useState(() => instantToJalaliIso(Date.now()));
  const [note, setNote] = useState("");
  const save = useStageActionMutation();
  const inspection = action.mode === "prep";
  const lineValue = (id: string) => prepared[id] ?? { qty: "", matched: false, reason: "" };
  const updateLine = (id: string, patch: Partial<ReturnType<typeof lineValue>>) => setPrepared((old) => ({ ...old, [id]: { ...lineValue(id), ...patch } }));
  const qty = (text: string) => /^\d+(?:[.٫]\d{1,3})?$/.test(toEnDigits(text)) ? Number(toEnDigits(text).replace("٫", ".")) : NaN;
  const checked = lines.filter((line) => qty(lineValue(line.id).qty) === line.qty && lineValue(line.id).matched).length;
  const canSubmit = lines.every((line) => {
    const value = lineValue(line.id);
    return Number.isFinite(qty(value.qty)) && ((qty(value.qty) === line.qty && value.matched) || value.reason.trim());
  });
  const title = action.mode === "receipt" ? "رسید تحویل " + (order?.reference ?? manual?.id) : action.mode === "prep"
    ? "بررسی و آماده‌سازی" : action.mode === "return" ? "بازگشت به آماده‌سازی" : "ثبت تحویل";
  return <Dialog open size="lg" title={title} onClose={onClose}>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      if (!order || action.mode === "receipt") return;
      const input: StageAction = action.mode === "return" ? { action: "depotReturn", note }
        : action.mode === "deliver" ? { action: "deliver", to: person, date, note }
          : { action: "depotInspect", lines: lines.map((line) => ({ id: line.id, ...lineValue(line.id), qty: qty(lineValue(line.id).qty) })) };
      save.mutate({ id: order.id, data: input }, { onSuccess: onSaved });
    }}>
      <p><bdi>{order?.reference ?? manual?.id}</bdi> · {order?.customer ?? manual?.recipient}</p>
      {action.mode !== "return" ? <DataTable caption="اقلام سفارش" rows={lines} rowKey={(line) => line.id} columns={[
        { key: "item", header: "کالا و مشخصات", render: (line) => line.name + ("color" in line && line.color ? " · " + line.color : "") },
        { key: "qty", header: inspection ? "مقدار سفارش" : "مقدار", render: (line) => toFaDigits(line.qty) + " " + line.unit },
        ...(inspection ? [{ key: "prepared", header: "مقدار آماده‌شده", render: (line: typeof lines[number]) =>
          <input className="input" inputMode="decimal" aria-label="مقدار آماده‌شده" value={lineValue(line.id).qty}
            onChange={(event) => updateLine(line.id, { qty: event.target.value })} /> },
        { key: "matched", header: "نتیجه تطبیق", render: (line: typeof lines[number]) => {
          const value = lineValue(line.id);
          const number = qty(value.qty);
          return <><label><input type="checkbox" checked={value.matched} onChange={(event) =>
            updateLine(line.id, { matched: event.target.checked, ...(event.target.checked ? { qty: String(line.qty) } : {}) })} /> مطابق سفارش</label>
            {Number.isFinite(number) && (number !== line.qty || !value.matched) ?
              <input className="input" placeholder="دلیل مغایرت" aria-label="دلیل مغایرت" value={value.reason}
                onChange={(event) => updateLine(line.id, { reason: event.target.value })} /> : null}</>;
        } }] : []),
      ]} /> : null}
      {inspection ? <p role="status">{toFaDigits(checked)} از {toFaDigits(lines.length)} قلم آماده است</p> : null}
      {action.mode === "deliver" ? <div className="toolbar">
        <label className="field">نام تحویل‌گیرنده<input className="input" required value={person} onChange={(event) => setPerson(event.target.value)} /></label>
        <JalaliDateInput label="تاریخ تحویل" value={date} onChange={setDate} required />
      </div> : null}
      {action.mode === "deliver" || action.mode === "return" ? <label className="field">{action.mode === "return" ? "دلیل بازگشت" : "توضیح اختیاری"}
        <textarea className="textarea" required={action.mode === "return"} value={note} onChange={(event) => setNote(event.target.value)} /></label> : null}
      {action.mode === "receipt" ? <>
        <p>تاریخ تحویل · {order?.receipt ? dateLabel(order.receipt.t) : toFaDigits(manual?.exitDate ?? "—")}</p>
        <p>تحویل‌گیرنده · {order?.receipt?.to ?? manual?.deliveredTo ?? "—"}</p>
        <p>{order?.receipt?.note ?? manual?.deliveryNote}</p>
      </> : null}
      {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
      <div className="toolbar">
        {action.mode === "receipt" ? null : <Button type="submit" disabled={(inspection && !canSubmit) || (action.mode === "deliver" && !parseJalaliIso(date))}
          isLoading={save.isPending}>{inspection ? checked === lines.length ? "تأیید آماده‌سازی" : "ثبت مغایرت"
            : action.mode === "deliver" ? "تأیید تحویل به مشتری" : "بازگشت به آماده‌سازی"}</Button>}
        <Button variant="ghost" onClick={onClose}>{action.mode === "receipt" ? "بستن" : "انصراف"}</Button>
      </div>
    </form>
  </Dialog>;
}
