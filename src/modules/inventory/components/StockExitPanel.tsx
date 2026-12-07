"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { Button, Card, DataTable, Dialog, MoneyInput, type Column } from "@components/ui";
import { JalaliDateInput } from "@components/shared";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { PageHeader } from "@components/shared/PageHeader";
import { Icon } from "@components/ui/Icon";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { instantToJalaliIso } from "@core/calendar";
import { formatToman, parseTomanInputToRial, toEnDigits, toFaDigits } from "@core/formatting";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useCatalogMaterialsQuery, useCatalogProductsQuery } from "../hooks/useCatalog";
import { useSaveStockExit, useStockExits } from "../hooks/useStockExits";
import { createStockExitSchema, rawExitReasons, type ChangeStockExit, type CreateStockExit, type StockExitWarehouse } from "../schemas/stock-exit.schema";
import type { StockExitRow, StockExitStatus } from "../types/stock-exit.types";
import type { DepotStockRow } from "../types/depot-stock.types";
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

const variantLabel = ({ name, model, color, grade }: { name: string; model?: string | null; color?: string | null; grade?: string | null }) =>
  [name, model, color, grade].filter(Boolean).join(" · ");
const variantKey = (itemId: string, model?: string | null, color?: string | null, grade?: string | null) =>
  JSON.stringify([itemId, model ?? "", color ?? "", grade ?? ""]);

function useDepotExitStock(enabled = true) {
  return useQuery({ queryKey: [...queryKeys.stock.list("depot"), "exit-variants"], enabled, queryFn: async () => {
    const results = await Promise.all(["prod", "agency"].map((line) => apiFetch<{ items: DepotStockRow[] }>(`/api/stock/depot?line=${line}`)));
    return results.flatMap(({ items }) => items);
  } });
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
  if (warehouse === "depot" && modal.kind !== "form" && modal.row) {
    return <DepotExitRecordDialog row={modal.row} kind={modal.kind} onClose={onClose} onSaved={onSaved} />;
  }
  return <StockExitEditor warehouse={warehouse} modal={modal} onClose={onClose} onSaved={onSaved} />;
}

function StockExitEditor({ warehouse, modal, onClose, onSaved }: {
  warehouse: StockExitWarehouse; modal: Modal; onClose: () => void; onSaved: (row: StockExitRow) => void;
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
    form: row ? raw ? "اصلاح درخواست خروج" : "اصلاح خروج دستی" : raw ? "ثبت درخواست خروج" : "ثبت خروج دستی",
    review: raw ? "قیمت‌گذاری و تأیید خروج" : "جزئیات درخواست خروج",
    deliver: raw ? "ثبت خروج" : "ثبت تحویل خروج دستی",
    details: row?.status === "delivered" && !raw ? "رسید خروج RC-" + row.id : "جزئیات درخواست خروج",
    cancel: "لغو درخواست خروج",
  }[kind];

  return (
    <Dialog open size="lg" title={title} onClose={() => { if (!save.isPending) onClose(); }}>
      {row?.feedback ? <p className="field-hint">دلیل برگشت · {row.feedback}</p> : null}
      {kind === "form" ? raw ? <StockExitForm warehouse={warehouse} row={row} pending={save.isPending} onSave={(draft) => void submit(draft)} />
        : <DepotExitForm row={row} pending={save.isPending} onSave={(draft) => void submit(draft)} /> : null}
      {kind !== "form" && row ? (
        <form className="stack gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <p><bdi>{toFaDigits(row.id)}</bdi> · {row.recipient} · {row.reason}</p>
          {row.note ? <p>{row.note}</p> : null}
          <DataTable rows={row.lines} rowKey={(line) => line.id} caption="اقلام خروج" columns={[
            { key: "item", header: raw ? "ماده اولیه" : "کالا", render: (line) => raw ? line.name : variantLabel(line) },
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

function DepotExitRecordDialog({ row, kind, onClose, onSaved }: {
  row: StockExitRow; kind: Exclude<Modal["kind"], "form">; onClose: () => void; onSaved: (row: StockExitRow) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const review = kind === "review";
  const delivery = kind === "deliver";
  const receipt = kind === "details" && row.status === "delivered";
  const save = useSaveStockExit();
  const stock = useDepotExitStock(review);
  const [error, setError] = useState("");
  const [date, setDate] = useState(() => instantToJalaliIso(Date.now()));
  const byVariant = new Map(stock.data?.map((item) => [variantKey(item.productId, item.model, item.color, item.grade), item.available]));
  const getAvailable = (line: StockExitRow["lines"][number]) => {
    if (!stock.data) return null;
    if ([line.model, line.color, line.grade].every((value) => typeof value !== "string")) {
      return Math.max(0, stock.data.filter((item) => item.productId === line.itemId).reduce((sum, item) => sum + item.available, 0));
    }
    return Math.max(0, byVariant.get(variantKey(line.itemId, line.model, line.color, line.grade)) ?? 0);
  };
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const close = () => { if (!save.isPending) dialog.current?.close(); };
  const title = receipt ? <>رسید خروج <bdi>RC-{row.id}</bdi></> : delivery ? "ثبت تحویل خروج دستی"
    : kind === "cancel" ? "لغو درخواست خروج" : "جزئیات درخواست خروج";
  const actor = [...row.events].reverse().find((event) => event.action === "تحویل ثبت شد")?.actor;
  const submitText = review ? "ثبت تصمیم" : delivery ? "تأیید تحویل" : kind === "cancel" ? "تأیید لغو" : "";
  return <dialog id="br-dlg" ref={dialog} className="modal dlg-wide depot-exit-dialog" aria-labelledby="br-dlg-t"
    onClose={onClose} onCancel={(event) => { if (save.isPending) event.preventDefault(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <form noValidate onSubmit={async (event) => {
      event.preventDefault();
      if (!submitText || save.isPending) return;
      const fields = new FormData(event.currentTarget);
      const field = (name: string) => String(fields.get(name) ?? "").trim();
      const version = row.version;
      let command: ChangeStockExit;
      if (review && field("decision") === "return") {
        const feedback = field("feedback");
        if (!feedback) return setError("دلیل برگشت را وارد کنید.");
        command = { action: "return", version, feedback };
      } else if (review) {
        const prices = row.lines.map((_, index) => {
          const value = toEnDigits(field("price-" + index)).replace("٫", ".");
          return !value ? null : /^\d+(?:\.\d{1,3})?$/.test(value) ? Math.round(Number(value) * 10) : NaN;
        });
        if (prices.some((price) => price !== null && !Number.isSafeInteger(price))) return setError("قیمت هر قلم را به‌صورت عدد معتبر وارد کنید.");
        command = { action: "approve", version, prices };
      } else if (delivery) {
        const deliveredTo = field("person");
        if (!deliveredTo || !date || date > instantToJalaliIso(Date.now())) return setError("نام تحویل‌گیرنده و تاریخ معتبر را وارد کنید.");
        command = { action: "deliver", version, deliveredTo, date, note: field("note") };
      } else {
        command = { action: "cancel", version };
      }
      setError("");
      try { onSaved(await save.mutateAsync({ id: row.id, command })); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "ذخیره انجام نشد."); }
    }}>
      <div className="modal-h"><h2 id="br-dlg-t">{title}</h2><button type="button" className="icon-btn" data-x="" aria-label="بستن" onClick={close}><Icon name="x" /></button></div>
      <div className="modal-b">
        <p><bdi>{row.id}</bdi> · {row.recipient} · {row.reason}</p>
        {row.feedback && <p className="hint">دلیل برگشت · {row.feedback}</p>}
        {kind !== "cancel" && <div className="table-wrap"><table className="tbl"><thead><tr>
          <th>کالا</th><th>مقدار</th>{review && <th>موجودی آزاد</th>}<th>قیمت واحد (تومان)</th>
        </tr></thead><tbody>{row.lines.map((line, index) => {
          const available = review ? getAvailable(line) : null;
          const shortage = available === null ? 0 : Math.round((line.qty - available) * 1000) / 1000;
          return <tr key={line.id}><td>{variantLabel(line)}</td><td>{qtyText(line.qty)} {line.unit}</td>
            {review && <td>{available === null ? "—" : qtyText(available) + " " + line.unit}
              {shortage > 0 && <small className="red-t">کسری {qtyText(shortage)} {line.unit}</small>}</td>}
            <td>{review ? <input className="input" inputMode="decimal" data-price={index} name={"price-" + index} aria-label={"قیمت واحد " + variantLabel(line)} />
              : typeof line.price === "number" ? formatToman(line.price) : "—"}</td></tr>;
        })}</tbody></table></div>}
        {review && <>
          <label className="field"><span>تصمیم مدیر</span><select className="select" id="exit-decision" name="decision"><option value="approve">تأیید و رزرو</option><option value="return">برگشت برای اصلاح</option></select></label>
          <label className="field"><span>دلیل برگشت</span><input className="input" id="exit-feedback" name="feedback" maxLength={500} /></label>
        </>}
        {delivery && <>
          <label className="field"><span>نام تحویل‌گیرنده</span><input className="input" id="exit-person" name="person" maxLength={120} /></label>
          <label className="field"><span>تاریخ تحویل</span><JalaliDatePicker id="exit-date" value={date} onChange={setDate} /></label>
          <label className="field"><span>توضیح اختیاری</span><textarea className="input" id="exit-note" name="note" maxLength={500} /></label>
        </>}
        {receipt && <>
          <p>تحویل‌گیرنده · {row.deliveredTo ?? "—"}</p><p>تاریخ تحویل · {row.exitDate ? toFaDigits(row.exitDate) : "—"}</p>
          <p>ثبت‌کننده · {actor ?? "—"}</p>{row.deliveryNote && <p>توضیح · {row.deliveryNote}</p>}
        </>}
        {submitText && <p data-save-error role="alert" className="red-t">{error}</p>}
      </div>
      <div className="modal-f"><button type="button" className="btn" data-x="" onClick={close}>انصراف</button>
        {submitText && <button type="submit" className="btn btn-primary" id="br-dlg-ok" disabled={save.isPending}>{submitText}</button>}</div>
    </form>
  </dialog>;
}

function DepotExitForm({ row, pending, onSave }: { row?: StockExitRow; pending: boolean; onSave: (draft: CreateStockExit) => void }) {
  const stock = useDepotExitStock();
  const previous = new Map(row?.lines.map((line) => [variantKey(line.itemId, line.model, line.color, line.grade), line]));
  const [lines, setLines] = useState(() => row?.lines.map((line) => ({ id: line.id, key: variantKey(line.itemId, line.model, line.color, line.grade), qty: qtyText(line.qty) }))
    ?? [{ id: "first", key: "", qty: "" }]);
  const [error, setError] = useState("");
  if (stock.isPending) return <LoadingState label="بارگذاری موجودی…" />;
  if (stock.isError) return <ErrorState message={stock.error.message} onRetry={() => void stock.refetch()} />;
  const options = new Map(stock.data.flatMap((item) => {
    const key = variantKey(item.productId, item.model, item.color, item.grade);
    const available = item.available + (row?.status === "approved" ? previous.get(key)?.qty ?? 0 : 0);
    return available > 0 || previous.has(key) ? [[key, { ...item, available }] as const] : [];
  }));
  const update = (id: string, change: { key?: string; qty?: string }) => setLines((current) => current.map((line) => line.id === id ? { ...line, ...change } : line));
  return <form noValidate className="stack gap-4" onSubmit={(event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const recipient = String(values.get("recipient") ?? "").trim();
    const reason = String(values.get("reason") ?? "").trim();
    if (!recipient || !reason) return setError("گیرنده و علت خروج را وارد کنید.");
    if (!lines.length) return setError("حداقل یک قلم اضافه کنید.");
    if (new Set(lines.map(({ key }) => key)).size !== lines.length) return setError("هر مشخصات کالا را در یک ردیف وارد کنید.");
    const items = lines.map((line) => {
      const option = options.get(line.key);
      const original = previous.get(line.key);
      const quantity = toEnDigits(line.qty).trim().replace("٫", ".");
      const qty = /^\d+(?:\.\d{1,3})?$/.test(quantity) ? Number(quantity) : NaN;
      return { itemId: option?.productId ?? original?.itemId ?? "", qty,
        model: option?.model ?? original?.model ?? undefined, color: option?.color ?? original?.color ?? undefined, grade: option?.grade ?? original?.grade ?? undefined };
    });
    const parsed = createStockExitSchema.safeParse({ warehouse: "depot", recipient, reason, note: row?.note ?? "", lines: items });
    if (!parsed.success) return setError("کالا و مقدار معتبر با واحد همان کالا را وارد کنید.");
    setError("");
    onSave(parsed.data);
  }}>
    <label className="field"><span>گیرنده</span><input className="input" id="exit-recipient" name="recipient" maxLength={120} defaultValue={row?.recipient} /></label>
    <label className="field"><span>علت خروج</span><input className="input" id="exit-reason" name="reason" maxLength={120} defaultValue={row?.reason} /></label>
    <div className="table-wrap"><table className="tbl"><thead><tr>{["محصول و موجودی آزاد", "مقدار خروج", "واحد", "اقدام"].map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
      <tbody>{lines.map((line) => <tr key={line.id}>
        <td><select className="select" aria-label="انتخاب محصول" value={line.key} onChange={(event) => update(line.id, { key: event.target.value })}>
          <option value="">انتخاب کالا</option>{[...options].map(([key, item]) => <option key={key} value={key}>{variantLabel(item)} · آزاد {qtyText(item.available)} {item.unit}</option>)}
          {line.key && !options.has(line.key) && previous.has(line.key) ? <option value={line.key}>{variantLabel(previous.get(line.key)!)}</option> : null}
        </select></td>
        <td><input className="input" inputMode="decimal" aria-label="مقدار خروج" value={line.qty} onChange={(event) => update(line.id, { qty: event.target.value })} /></td>
        <td data-unit>{options.get(line.key)?.unit ?? previous.get(line.key)?.unit ?? "—"}</td>
        <td><button type="button" className="btn btn-sm" data-manual="remove" onClick={() => setLines((current) => current.filter(({ id }) => id !== line.id))}>حذف</button></td>
      </tr>)}</tbody></table></div>
    <button type="button" className="btn btn-sm" data-manual="add" disabled={lines.length >= 50}
      onClick={() => setLines((current) => [...current, { id: crypto.randomUUID(), key: "", qty: "" }])}>افزودن قلم</button>
    <p data-save-error role="alert" className="field-error">{error}</p>
    <div><Button type="submit" isLoading={pending}>ارسال برای تأیید مدیر</Button></div>
  </form>;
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
