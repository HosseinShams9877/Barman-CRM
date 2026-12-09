"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Dialog } from "@components/ui";
import { LoadingState, useToast } from "@components/feedback";
import { formatPhoneFa, formatToman, toEnDigits, toFaDigits } from "@core/formatting";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useAccountQuery } from "@modules/customers/hooks/useAccount";
import { useOrderDetailQuery, useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { usePrintTokenMutation, useStageActionMutation } from "@modules/orders/hooks/useOrderMutations";
import { OrderFormDialog } from "@modules/orders/components/OrderFormDialog";
import { PAYMENT_KIND_LABELS, PAYMENT_PRESETS } from "@modules/orders/constants";
import { generatePlan, presetToParams } from "@modules/orders/services/planGenerator";
import type { OrderDetail } from "@modules/orders/types/order.types";

const date = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const pageSize = 4;

export function ManagementReviewQueue({ salesManager = false }: { salesManager?: boolean }) {
  const url = useSearchParams();
  const [search, setSearch] = useState(() => url.get("q") ?? "");
  const [agent, setAgent] = useState(() => salesManager ? url.get("agent") ?? "" : "");
  const [selected, setSelected] = useState(() => url.get("id"));
  const [page, setPage] = useState(1);
  const permissions = useMeQuery().data?.permissions ?? [];
  const query = useOrdersQuery({
    q: toEnDigits(search.trim()).replace(/[يى]/g, "ی").replace(/ك/g, "ک"), stage: salesManager ? 2 : 3,
    status: "open", ownerId: agent || null, page, pageSize, task: salesManager ? "review" : "approve",
  });
  const document = salesManager ? "پیش‌فاکتور" : "فاکتور";
  const columns = [`شماره ${document}`, "مشتری", salesManager ? "کارشناس" : "ارسال‌کننده", "زمان ارسال", "مبلغ کل (تومان)", "بررسی"];
  const searchLabel = `شماره ${document} یا نام مشتری`;
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / pageSize));

  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      setSearch(params.get("q") ?? "");
      setAgent(salesManager ? params.get("agent") ?? "" : "");
      setSelected(params.get("id"));
      setPage(1);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [salesManager]);

  function href(query: string, id: string | null, owner = agent): string {
    const params = new URLSearchParams(url);
    if (query) params.set("q", query);
    else params.delete("q");
    if (id) params.set("id", id);
    else params.delete("id");
    if (owner) params.set("agent", owner);
    else if (salesManager) params.delete("agent");
    return "/" + (params.size ? "?" + params : "") + (typeof window === "undefined" ? "" : window.location.hash);
  }

  function updateSearch(value: string, owner = agent) {
    setSearch(value);
    setAgent(owner);
    setPage(1);
    window.history.replaceState(null, "", href(value, selected, owner));
  }

  function selectReview(id: string | null) {
    setSelected(id);
    window.history.replaceState(null, "", href(search, id));
  }

  // The Demo keeps the search term and opened review in the URL without adding history entries.
  return <section className="card invoice-list review-queue-card" aria-labelledby="management-review-title">
    <h2 id="management-review-title">{salesManager ? "پیش‌فاکتورهای در انتظار بررسی" : "فاکتورهای در انتظار تأیید"}</h2>
    <div className="invoice-filters">
      <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={search}
        onChange={(event) => updateSearch(event.target.value)} />
      {salesManager && <label><select aria-label="کارشناس فروش" value={agent} onChange={(event) => updateSearch(search, event.target.value)}>
        <option value="">همه کارشناسان</option>{query.data?.reviewAgents?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
      <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar
        onClick={() => updateSearch("", "")}>پاک کردن فیلترها</button>
    </div>
    <div id="review-queue" aria-live="polite">
      {query.isLoading ? <LoadingState /> : query.isError ? <p className="error">
        دریافت صف انجام نشد. <button className="btn" type="button" data-retry onClick={() => void query.refetch()}>تلاش دوباره</button>
      </p> : !query.data?.items.length ? <p className="invoice-empty">
        {page > pages ? <button type="button" className="btn subtle" onClick={() => setPage(pages)}>بازگشت به آخرین صفحه</button> : "پیش‌فاکتوری برای بررسی پیدا نشد."}
      </p> : <>
        <table className="data-table invoice-table">
          <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{query.data.items.map((row) => {
            const destination = href(search, row.id);
            const cells = [<bdi key="id">{toFaDigits(row.id)}</bdi>, row.accountName, row.reviewSenderName, date.format(row.stageAt || row.createdAt),
              "calc" in row && permissions.includes("money.view") ? toFaDigits(formatToman(row.calc.total)) : "—",
              <a key="action" className="btn review-open" data-review href={destination} onClick={(event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                selectReview(row.id);
              }}>بررسی</a>];
            return <tr key={row.id}>{columns.map((label, index) => <td key={label} data-label={label}><div>{cells[index] ?? "—"}</div></td>)}</tr>;
          })}</tbody>
        </table>
        {pages > 1 ? <div className="compact-paging">
          <button className="btn subtle" type="button" data-queue-page="-1" disabled={page === 1} onClick={() => setPage(page - 1)}>قبلی</button>
          <span className="muted">{toFaDigits(page)} از {toFaDigits(pages)}</span>
          <button className="btn subtle" type="button" data-queue-page="1" disabled={page === pages} onClick={() => setPage(page + 1)}>بعدی</button>
        </div> : null}
      </>}
    </div>
    {selected ? <ManagementReview key={selected} id={selected} salesManager={salesManager} sender={query.data?.items.find((row) => row.id === selected)?.reviewSenderName}
      close={() => selectReview(null)} /> : null}
  </section>;
}

function ManagementReview({ id, sender, close, salesManager }: { id: string; sender?: string; close: () => void; salesManager: boolean }) {
  const query = useOrderDetailQuery(id);
  const order = query.data;
  if (order?.stage === (salesManager ? 2 : 3) && order.status === "open" && "calc" in order) {
    return <ReviewDialog order={order} sender={sender} close={close} salesManager={salesManager} />;
  }
  return <Dialog open title={`بررسی ${salesManager ? "پیش‌فاکتور" : "فاکتور"} ${toFaDigits(id)}`} size="lg" onClose={close}>
    {query.isPending ? <LoadingState /> : query.error ? <p role="alert">{query.error.message}</p>
      : <p role="status">این پیش‌فاکتور دیگر در صف بررسی نیست.</p>}
  </Dialog>;
}

function ReviewDialog({ order, sender, close, salesManager }: { order: OrderDetail; sender?: string; close: () => void; salesManager: boolean }) {
  const [mode, setMode] = useState<"review" | "return" | "edit">("review");
  const [reason, setReason] = useState("");
  const [version, setVersion] = useState(order.updatedAt);
  const account = useAccountQuery(order.accountId).data;
  const stage = useStageActionMutation();
  const print = usePrintTokenMutation();
  const toast = useToast();
  const { calc } = order;
  const netProfit = typeof order.netProfit === "number" ? order.netProfit : null;
  const contactPhone = account?.contacts.find((contact) => contact.name === order.contactName)?.phone || account?.phones[0]?.number;
  const sentBy = sender ?? (salesManager ? order.ownerName : order.stageLog.find((log) => log.toStage === 3)?.byName) ?? order.createdByName ?? "—";
  const preset = PAYMENT_PRESETS.find((entry) => entry.key === order.preset);
  const planInput = preset ? presetToParams(preset) : order.planBuilder;
  const planRows = order.quotePlan ?? order.invoicePlan ?? (planInput ? generatePlan(planInput, calc.total).rows : []);
  const amount = (value: number) => `${toFaDigits(formatToman(value))} تومان`;
  const changed = version !== order.updatedAt;

  function decide(action: "approve" | "return") {
    stage.mutate({ id: order.id, data: action === "approve"
      ? { action, reviewVersion: version }
      : { action, note: reason.trim(), reviewVersion: version } }, {
      onSuccess: () => {
        close();
        if (!salesManager) toast.push(action === "approve" ? "فاکتور تأیید شد و آمادهٔ ارسال برای مشتری است." : "فاکتور برای اصلاح به مدیر فروش برگشت.", "success");
      },
    });
  }

  if (mode === "edit") return <OrderFormDialog open order={order} canRecordCosts={!salesManager} quoteRole={salesManager ? "sales" : "management"}
    onSaved={(updated) => setVersion(updated.updatedAt)} onClose={() => setMode("review")} />;

  if (mode === "return") return <Dialog open title="برگشت برای اصلاح" onClose={() => setMode("review")}>
    <form className="stack gap-3" onSubmit={(event) => { event.preventDefault(); if (reason.trim() && !changed) decide("return"); }}>
      <p>پیش‌فاکتور <bdi>{toFaDigits(order.id)}</bdi></p>
      <label className="field">{salesManager ? "برای کارشناس فروش" : "برای مدیر فروش"}<input className="input" readOnly value={sentBy} /></label>
      <label className="field">دلیل برگشت<textarea className="input" required maxLength={1000} rows={3} value={reason}
        onChange={(event) => setReason(event.target.value)} /></label>
      {stage.error || changed ? <p role="alert" className="field-error">{changed ? "وضعیت فاکتور تغییر کرده است. پرونده را دوباره باز کنید." : stage.error?.message}</p> : null}
      <div className="dialog-actions">
        <button type="button" className="btn subtle" onClick={() => { stage.reset(); setMode("review"); }}>انصراف</button>
        <button type="submit" className="btn primary" disabled={!reason.trim() || changed || stage.isPending}>ارسال برای اصلاح</button>
      </div>
    </form>
  </Dialog>;

  // The tab opens inside the click (popup blockers allow it) and is pointed at the customer print page once the token arrives.
  const openPdf = () => {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    print.mutate({ id: order.id, view: "invoice" }, {
      onSuccess: ({ token }) => {
        const href = `/print/orders/${encodeURIComponent(order.id)}?t=${encodeURIComponent(token)}`;
        if (tab) tab.location.href = href;
        else window.open(href, "_blank", "noopener");
      },
      onError: () => tab?.close(),
    });
  };
  const pdfButton = <button type="button" className="btn subtle" disabled={print.isPending} onClick={openPdf}>مشاهده PDF</button>;

  return <Dialog open title={`بررسی ${salesManager ? "پیش‌فاکتور" : "فاکتور"} ${toFaDigits(order.id)}`} size="lg" className="review-dialog-wide" onClose={close}
    headerActions={pdfButton}
    description={salesManager ? order.accountName ?? "—" : `${order.accountName ?? "—"} · ${sentBy} · در انتظار تأیید مدیر`}>
    <div className={salesManager ? "management-review review-body" : "management-review"}>
      {salesManager && <ol className="invoice-progress review-progress" aria-label="مسیر سفارش">
        <li className="done"><b>✓</b> ثبت پیش‌فاکتور</li><li aria-current="step"><b>۲</b> بررسی مدیر فروش</li><li><b>۳</b> تأیید مدیریت</li>
      </ol>}
      {order.backNote ? <p className="hint">دلیل برگشت: {order.backNote.text}</p> : null}
      <section className="review-block"><h3>اطلاعات مشتری</h3><ReviewFacts rows={[
        ["نام مشتری", order.accountName ?? "—"], ["کد مشتری", toFaDigits(order.accountId ?? "—")], [salesManager ? "مسئول تماس" : "پیش‌فاکتور به نام", order.contactName ?? "—"],
        ["تلفن", contactPhone ? <bdi dir="ltr" className="phone-ltr">{formatPhoneFa(contactPhone)}</bdi> : "—"], ["کارشناس", order.ownerName ?? "—"],
      ]} /></section>
      <section className="review-block"><h3>اقلام پیش‌فاکتور</h3>
        {order.items.length ? <ReviewTable columns={["محصول", "رنگ", "مقدار", "فی", "مبلغ"]} rows={order.items.map((item) => ({
          key: item.id, cells: [item.productName, item.color || "—", `${toFaDigits(item.qty)} ${item.unit}`, amount(item.price),
            amount(item.qty * item.price - Math.round(item.qty * item.price * item.discount / 100))],
        }))} /> : <p className="muted">قلمی ثبت نشده است.</p>}
      </section>
      <div className="review-columns">
        <section className="review-block"><h3>تخفیف و هزینه‌ها</h3><ReviewFacts rows={[
          ["جمع اقلام", amount(calc.sub)], ["تخفیف", amount(calc.disc)], ["حمل", amount(order.ship)], ["نصب", amount(order.install)],
          ["مالیات", amount(calc.vat)], ["جمع کل", amount(calc.total)],
        ]} /></section>
        <section className="review-block"><h3>شرایط پرداخت</h3>
          {planRows.length ? <ReviewTable columns={["روش", "مبلغ", "سررسید"]} rows={planRows.map((row, index) => ({
            key: index, cells: [PAYMENT_KIND_LABELS[row.kind], amount(row.amount), row.due ? toFaDigits(row.due) : "هنگام تأیید"],
          }))} /> : <p className="muted">شرایط پرداخت ثبت نشده است.</p>}
        </section>
      </div>
      {(!salesManager || order.note) && <section className="review-block"><h3>توضیحات مشتری</h3><p>{order.note || "توضیحی ثبت نشده است."}</p></section>}
      {!salesManager && <details className="review-block"><summary>سود خالص فاکتور · <strong>{netProfit === null ? "بهای تمام‌شده ناقص است" : amount(netProfit)}</strong></summary>
        <ReviewFacts rows={[["فروش بدون مالیات", amount(calc.net)],
          ["بهای تمام‌شده", netProfit === null ? "ثبت نشده" : amount(calc.net - (order.directExpenses ?? 0) - netProfit)],
          ["هزینه مستقیم", amount(order.directExpenses ?? 0)]]} />
        <p className="hint">برای ثبت یا تغییر هزینه‌ها، «اصلاح فاکتور» را بزنید.</p>
      </details>}
      {stage.error || print.error || changed ? <p role="alert" className="field-error">
        {changed ? "وضعیت فاکتور تغییر کرده است. پرونده را دوباره باز کنید." : (stage.error ?? print.error)?.message}
      </p> : null}
      <footer className="dialog-actions">
        <button type="button" className="btn primary" data-approve disabled={changed || stage.isPending} onClick={() => decide("approve")}>{salesManager ? "ارسال برای مدیریت" : "تأیید نهایی"}</button>
        <button type="button" className="btn subtle" disabled={stage.isPending} onClick={() => setMode("edit")}>{salesManager ? "اصلاح پیش‌فاکتور" : "اصلاح فاکتور"}</button>
        <button type="button" className="btn review-return" disabled={changed || stage.isPending} onClick={() => { stage.reset(); setMode("return"); }}>برگشت برای اصلاح</button>
      </footer>
    </div>
  </Dialog>;
}

function ReviewFacts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="review-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function ReviewTable({ columns, rows }: { columns: string[]; rows: { key: string | number; cells: ReactNode[] }[] }) {
  return <table className="data-table invoice-table">
    <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map((row) => <tr key={row.key}>{columns.map((label, index) => <td key={label} data-label={label}><div>{row.cells[index]}</div></td>)}</tr>)}</tbody>
  </table>;
}
