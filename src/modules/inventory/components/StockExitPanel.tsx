"use client";

import { useState } from "react";
import { Button, Card, DataTable, Dialog, MoneyInput, type Column } from "@components/ui";
import { JalaliDateInput } from "@components/shared";
import { PageHeader } from "@components/shared/PageHeader";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { instantToJalaliIso } from "@core/calendar";
import { formatToman, parseTomanInputToRial, toEnDigits, toFaDigits } from "@core/formatting";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useCatalogMaterialsQuery, useCatalogProductsQuery } from "../hooks/useCatalog";
import { useSaveStockExit, useStockExits } from "../hooks/useStockExits";
import { createStockExitSchema, rawExitReasons, type ChangeStockExit, type CreateStockExit, type StockExitWarehouse } from "../schemas/stock-exit.schema";
import type { StockExitRow, StockExitStatus } from "../types/stock-exit.types";
import "@/styles/globalCss/stock-review.css";

type ExitTab = "pending" | "approved" | "archive";
type Modal = { kind: "form" | "review" | "deliver" | "details" | "cancel"; row?: StockExitRow };
const labels: Record<StockExitStatus, string> = {
  pending: "در انتظار تأیید", returned: "برگشت برای اصلاح", approved: "تأییدشده",
  delivered: "تحویل‌شده", cancelled: "لغوشده",
};
const tabStates: Record<ExitTab, readonly StockExitStatus[]> = {
  pending: ["pending", "returned"], approved: ["approved"], archive: ["delivered", "cancelled"],
};

function normalize(value: string) {
  return toEnDigits(value).trim().toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\s|\u200c/g, "");
}

function qtyText(qty: number) {
  return toFaDigits(String(qty).replace(".", "٫"));
}

export function StockExitPanel({ warehouse, manager = false, inline = false }: {
  warehouse: StockExitWarehouse;
  manager?: boolean;
  inline?: boolean;
}) {
  const me = useMeQuery();
  const role = manager ? "management" : warehouse === "raw" ? "production" : "depot";
  const allowed = me.data?.roles.includes(role) ?? false;
  const money = me.data?.permissions.includes("money.view") ?? false;
  const raw = warehouse === "raw";
  const title = raw ? (manager ? "تأیید خروج مواد اولیه" : "خروج مواد اولیه") : (manager ? "تأیید خروج دستی دپو" : "درخواست‌های خروج");
  const query = useStockExits(warehouse, allowed);
  const [tab, setTab] = useState<ExitTab>("pending");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal | null>(null);
  const normalized = normalize(search);
  const tabs: [ExitTab, string][] = raw
    ? [["pending", "در انتظار تأیید"], ["approved", "تأییدشده‌ها"], ["archive", "بایگانی‌شده‌ها"]]
    : manager
      ? [["pending", "در انتظار بررسی"], ["approved", "تأییدشده"]]
      : [["pending", "در انتظار بررسی"], ["approved", "تأییدشده"], ["archive", "بایگانی‌شده‌ها"]];
  const rows = (query.data?.items ?? []).filter((row) => {
    const approvedDepotArchive = !raw && manager && tab === "approved" && row.status === "delivered";
    return (tabStates[tab].includes(row.status) || approvedDepotArchive)
      && [row.id, row.recipient, ...row.lines.map((line) => line.name)].some((value) => normalize(value).includes(normalized));
  });

  function actionFor(row: StockExitRow): Modal["kind"] {
    if (manager && row.status === "pending") return "review";
    if (!manager && row.status === "returned") return "form";
    if (!manager && row.status === "approved") return "deliver";
    return "details";
  }

  const columns: Column<StockExitRow>[] = [
    { key: "id", header: "شماره درخواست", render: (row) => <bdi>{toFaDigits(row.id)}</bdi> },
    ...(raw ? [
      { key: "item", header: "ماده اولیه", render: (row: StockExitRow) => row.lines[0]?.name },
      { key: "qty", header: "مقدار", render: (row: StockExitRow) => row.lines.map((line) => qtyText(line.qty) + " " + line.unit).join("، ") },
    ] : []),
    { key: "recipient", header: "گیرنده", render: (row) => row.recipient },
    { key: "reason", header: raw ? "دلیل خروج" : "علت", render: (row) => row.reason },
    ...(raw && money ? [{
      key: "price", header: "ارزش خروج (تومان)", render: (row: StockExitRow) => {
        const line = row.lines[0];
        return typeof line?.price === "number" ? formatToman(Math.round(line.qty * line.price)) : "—";
      },
    }] : []),
    { key: "date", header: raw && tab === "archive" ? "تاریخ خروج" : "تاریخ درخواست", render: (row) => <bdi>{toFaDigits(row.exitDate ?? instantToJalaliIso(row.createdAt))}</bdi> },
    { key: "status", header: "وضعیت", render: (row) => raw && manager && tab === "archive" ? "بایگانی‌شده" : labels[row.status] },
    { key: "actions", header: "اقدام", render: (row) => {
      const kind = actionFor(row);
      const label = { review: "بررسی", form: "اصلاح درخواست", deliver: raw ? "ثبت خروج" : "ثبت تحویل", details: raw ? "جزئیات" : "مشاهده" }[kind as Exclude<Modal["kind"], "cancel">];
      return <div className={manager ? "depot-actions" : "toolbar"}>
        <Button size="sm" variant={kind === "details" ? "ghost" : "primary"} onClick={() => setModal({ row, kind })}>{label}</Button>
        {!raw && !manager && row.status === "approved" ? <Button size="sm" variant="ghost" onClick={() => setModal({ row, kind: "form" })}>اصلاح</Button> : null}
        {!raw && !manager && ["pending", "returned", "approved"].includes(row.status) ? <Button size="sm" variant="ghost" onClick={() => setModal({ row, kind: "cancel" })}>لغو</Button> : null}
      </div>;
    } },
  ];

  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!allowed) return <ErrorState message="دسترسی به درخواست‌های این انبار را ندارید." />;
  return <div className={manager ? "manager-stock-review manager-exits" : undefined} data-warehouse={warehouse}
    style={manager ? undefined : { display: "contents" }}>
    {manager ? <div className="page-head"><h1>{title}</h1></div>
      : !inline ? <PageHeader title={title} icon="upload" /> : <h2 className="h3">{title}</h2>}
    <Card className={manager ? "depot-board" : undefined}>
      <div className={manager ? raw ? "raw-exit-tabs" : "depot-tabs" : "toolbar"}
        id={raw && manager ? "exit-tabs" : undefined} role="group"
        aria-label={raw && manager ? "وضعیت خروج مواد اولیه" : "وضعیت درخواست خروج"}>
        {tabs.map(([key, label]) => <Button key={key} variant={key === tab ? "primary" : "ghost"}
          data-exit-tab={raw && manager ? key === "archive" ? "archived" : key : undefined}
          data-exit-view={!raw && manager ? key : undefined} aria-pressed={key === tab} onClick={() => setTab(key)}>{label}</Button>)}
      </div>
      {!manager || raw ? <div className={manager ? "production-tools" : "toolbar panel-filter-bar"}>
        <input className="input" id={manager ? "exit-search" : undefined} type="search" aria-label="جست‌وجوی درخواست"
          placeholder={manager ? "شماره درخواست، ماده اولیه یا گیرنده" : "شماره درخواست، نام کالا یا گیرنده"}
          value={search} onChange={(event) => setSearch(event.target.value)} />
        <Button variant="ghost" disabled={!search} onClick={() => setSearch("")}>پاک کردن فیلترها</Button>
        {!manager ? <Button onClick={() => setModal({ kind: "form" })}>{raw ? "ثبت درخواست خروج" : "ثبت خروج دستی"}</Button> : null}
      </div> : null}
      {query.isLoading ? <LoadingState label="بارگذاری درخواست‌ها…" /> : query.isError
        ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : <div id={raw && manager ? "exit-result" : undefined}><DataTable caption={title} rows={rows} rowKey={(row) => row.id} columns={columns}
          className={raw && manager ? "production-table raw-exit-table" : undefined}
          empty={manager && !raw ? "درخواستی برای نمایش وجود ندارد." : "درخواستی در این فهرست پیدا نشد."} /></div>}
    </Card>
    {modal ? <StockExitDialog key={modal.kind + (modal.row?.id ?? "")} warehouse={warehouse} modal={modal} onClose={() => setModal(null)}
      onSaved={(row) => {
        setModal(null);
        setTab(!raw && manager && row.status === "delivered" ? "approved" : row.status === "delivered" || row.status === "cancelled" ? "archive" : row.status === "approved" ? "approved" : "pending");
      }} /> : null}
  </div>;
}

function StockExitDialog({ warehouse, modal, onClose, onSaved }: {
  warehouse: StockExitWarehouse;
  modal: Modal;
  onClose: () => void;
  onSaved: (row: StockExitRow) => void;
}) {
  const { row, kind } = modal;
  const save = useSaveStockExit();
  const toast = useToast();
  const raw = warehouse === "raw";
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [prices, setPrices] = useState(() => row?.lines.map(() => "") ?? []);
  const [date, setDate] = useState(() => instantToJalaliIso(Date.now()));
  const [receiver, setReceiver] = useState("");
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState<"approve" | "return">("approve");

  async function submit(draft?: CreateStockExit, action = decision) {
    setError("");
    try {
      if (!row && draft) {
        onSaved(await save.mutateAsync({ draft }));
      } else if (row) {
        const version = row.version;
        let command: ChangeStockExit;
        if (draft) command = { action: "resubmit", version, draft };
        else if (kind === "review") command = action === "approve"
          ? { action, version, prices: prices.map((price) => price ? parseTomanInputToRial(price) : null) }
          : { action, version, feedback };
        else if (kind === "deliver") command = { action: "deliver", version, date, deliveredTo: receiver, note };
        else command = { action: "cancel", version };
        onSaved(await save.mutateAsync({ id: row.id, command }));
      }
      toast.push("تغییرات درخواست ثبت شد.", "success");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ذخیره انجام نشد.");
    }
  }

  const title = {
    form: row ? "اصلاح درخواست خروج" : raw ? "ثبت درخواست خروج" : "ثبت خروج دستی",
    review: raw ? "قیمت‌گذاری و تأیید خروج" : "جزئیات درخواست خروج",
    deliver: raw ? "ثبت خروج" : "ثبت تحویل خروج دستی",
    details: row?.status === "delivered" && !raw ? "رسید خروج RC-" + row.id : "جزئیات درخواست خروج",
    cancel: "لغو درخواست خروج",
  }[kind];

  return (
    <Dialog open size="lg" title={title} onClose={() => { if (!save.isPending) onClose(); }}>
      {row?.feedback ? <p className="field-hint">دلیل برگشت · {row.feedback}</p> : null}
      {kind === "form" ? <StockExitForm warehouse={warehouse} row={row} pending={save.isPending} onSave={(draft) => void submit(draft)} /> : null}
      {kind !== "form" && row ? (
        <form className="stack gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <p><bdi>{toFaDigits(row.id)}</bdi> · {row.recipient} · {row.reason}</p>
          {row.note ? <p>{row.note}</p> : null}
          <DataTable rows={row.lines} rowKey={(line) => line.id} caption="اقلام خروج" columns={[
            { key: "item", header: raw ? "ماده اولیه" : "کالا", render: (line) => line.name },
            { key: "qty", header: "مقدار", render: (line) => qtyText(line.qty) + " " + line.unit },
            ...(kind === "review" || row.lines.some((line) => line.price !== undefined) ? [{
              key: "price", header: "قیمت واحد (تومان)",
              render: (line: StockExitRow["lines"][number]) => {
                const index = row.lines.findIndex((entry) => entry.id === line.id);
                return kind === "review"
                  ? <MoneyInput label={`قیمت هر ${line.unit}`} value={prices[index] ?? ""}
                    onChange={(value) => setPrices((prior) => prior.map((price, i) => i === index ? value : price))} />
                  : typeof line.price === "number" ? formatToman(line.price) : "—";
              },
            }] : []),
          ]} />
          {kind === "review" ? <>
            {raw ? <p>ارزش کل · {prices[0] && row.lines[0] ? formatToman(Math.round(parseTomanInputToRial(prices[0]) * row.lines[0].qty)) : "—"}</p> : (
              <label className="field">تصمیم مدیر
                <select className="select" id="exit-decision" value={decision} onChange={(event) => setDecision(event.target.value === "return" ? "return" : "approve")}>
                  <option value="approve">تأیید و رزرو</option><option value="return">برگشت برای اصلاح</option>
                </select>
              </label>
            )}
            <label className="field">دلیل برگشت {raw ? "(در صورت اصلاح)" : ""}
              {raw ? <textarea className="textarea" name="returnNote" rows={2} maxLength={500} value={feedback} onChange={(event) => setFeedback(event.target.value)} />
                : <input className="input" id="exit-feedback" maxLength={500} value={feedback} onChange={(event) => setFeedback(event.target.value)} />}
            </label>
          </> : null}
          {kind === "deliver" ? <>
            {!raw ? <label className="field">نام تحویل‌گیرنده
              <input className="input" required maxLength={120} value={receiver} onChange={(event) => setReceiver(event.target.value)} />
            </label> : null}
            <JalaliDateInput label={raw ? "تاریخ خروج" : "تاریخ تحویل"} required value={date} onChange={setDate} />
            {!raw ? <label className="field">توضیح اختیاری
              <textarea className="textarea" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
            </label> : null}
          </> : null}
          {kind === "details" ? <>
            {row.exitDate ? <p>تاریخ خروج · {toFaDigits(row.exitDate)} {row.deliveredTo ? "· " + row.deliveredTo : ""}</p> : null}
            {row.deliveryNote ? <p>{row.deliveryNote}</p> : null}
            <ol>{row.events.map((event) => <li key={event.id}>
              {toFaDigits(instantToJalaliIso(event.at))} · {event.action} · {event.actor}{event.note ? " · " + event.note : ""}
            </li>)}</ol>
          </> : (
            <div className="toolbar">
              <Button type="submit" isLoading={save.isPending}>{
                kind === "review" ? raw ? "تأیید درخواست" : "ثبت تصمیم" : kind === "cancel" ? "تأیید لغو"
                  : raw ? "تأیید و ثبت خروج" : "تأیید تحویل"
              }</Button>
              {kind === "review" && raw ? <Button variant="ghost" disabled={save.isPending} onClick={() => void submit(undefined, "return")}>برگشت برای اصلاح</Button> : null}
            </div>
          )}
        </form>
      ) : null}
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </Dialog>
  );
}

function StockExitForm({ warehouse, row, pending, onSave }: {
  warehouse: StockExitWarehouse;
  row?: StockExitRow;
  pending: boolean;
  onSave: (draft: CreateStockExit) => void;
}) {
  const raw = warehouse === "raw";
  const materials = useCatalogMaterialsQuery(raw);
  const products = useCatalogProductsQuery(!raw);
  const catalog = raw ? materials : products;
  const [lines, setLines] = useState(() => row?.lines.map((line) => ({
    key: line.id, item: raw ? line.name : line.itemId, qty: qtyText(line.qty),
  })) ?? [{ key: "first", item: "", qty: "" }]);
  const [recipient, setRecipient] = useState(row?.recipient ?? "");
  const [reason, setReason] = useState(row?.reason ?? "");
  const [note, setNote] = useState(row?.note ?? "");
  const [error, setError] = useState("");
  const items = catalog.data?.items ?? [];
  const resolve = (value: string) => {
    if (!raw) return items.find((item) => item.id === value);
    const key = normalize(value);
    const exact = items.filter((item) => [item.name, item.code].some((field) => normalize(field) === key));
    if (exact.length === 1) return exact[0];
    const matches = key ? items.filter((item) => [item.name, item.code].some((field) => normalize(field).startsWith(key))) : [];
    return matches.length === 1 ? matches[0] : undefined;
  };

  if (catalog.isLoading) return <LoadingState label="بارگذاری کاتالوگ…" />;
  if (catalog.isError) return <ErrorState message={catalog.error.message} onRetry={() => void catalog.refetch()} />;
  return (
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      const result = createStockExitSchema.safeParse({ warehouse, recipient, reason, note, lines: lines.map((line) => ({
        itemId: resolve(line.item)?.id ?? "", qty: Number(toEnDigits(line.qty).replace("٫", ".")),
      })) });
      if (!result.success) {
        setError(result.error.issues[0]?.message ?? "اطلاعات درخواست را بررسی کنید.");
        return;
      }
      setError("");
      onSave(result.data);
    }}>
      <label className="field">گیرنده<input className="input" required maxLength={120} value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
      <label className="field">{raw ? "دلیل خروج" : "علت خروج"}
        {raw ? <select className="select" required value={reason} onChange={(event) => setReason(event.target.value)}>
          <option value="">انتخاب کنید</option>{rawExitReasons.map((entry) => <option key={entry}>{entry}</option>)}
        </select> : <input className="input" required maxLength={120} value={reason} onChange={(event) => setReason(event.target.value)} />}
      </label>
      {lines.map((line) => {
        const item = resolve(line.item);
        return <div key={line.key} className="repeat-row">
          <label className="field">{raw ? "ماده اولیه" : "محصول"}
            {raw ? <input className="input" required list="exit-materials" placeholder="جست‌وجوی نام یا کد"
              value={line.item} onChange={(event) => setLines((prior) => prior.map((entry) => entry.key === line.key ? { ...entry, item: event.target.value } : entry))} />
              : <select className="select" required value={line.item} onChange={(event) => setLines((prior) => prior.map((entry) => entry.key === line.key ? { ...entry, item: event.target.value } : entry))}>
                <option value="">انتخاب محصول</option>{items.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>}
          </label>
          <label className="field">مقدار {item?.unit ? "(" + item.unit + ")" : ""}
            <input required inputMode="decimal" className="input" value={line.qty} onChange={(event) => setLines((prior) => prior.map((entry) => entry.key === line.key ? { ...entry, qty: event.target.value } : entry))} />
          </label>
          {!raw ? <Button variant="ghost" disabled={lines.length === 1} onClick={() => setLines((prior) => prior.filter((entry) => entry.key !== line.key))}>حذف قلم</Button> : null}
        </div>;
      })}
      {raw ? <datalist id="exit-materials">{items.map((item) => <option key={item.id} value={item.name}>{item.code}</option>)}</datalist> : (
        <Button variant="ghost" disabled={lines.length >= 50} onClick={() => setLines((prior) => [...prior, { key: crypto.randomUUID(), item: "", qty: "" }])}>افزودن قلم</Button>
      )}
      <label className="field">توضیحات اختیاری<textarea className="textarea" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      <div><Button type="submit" isLoading={pending}>ارسال برای تأیید مدیر</Button></div>
    </form>
  );
}
