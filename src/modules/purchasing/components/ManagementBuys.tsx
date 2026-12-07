"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ErrorState, LoadingState } from "@components/feedback";
import { Icon, type IconName } from "@components/ui/Icon";
import { toFaDigits } from "@core/formatting";
import { invoiceAmount, invoiceDate, normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import type { BuyStatus } from "../constants";
import { useBuyDetailQuery, useBuysQuery } from "../hooks/useBuys";
import type { BuyDetail, BuyDetailNoMoney, BuyListItem, BuyListItemNoMoney, PurchasePaymentTerm } from "../types/buy.types";
import { PurchaseTable } from "./PurchaseTable";
import { PurchaseEditor } from "./PurchaseEditor";

const kinds = { raw: "مواد اولیه", agency: "محصولات نمایندگی" };
const steps = ["تأیید مالی", "در انتظار تحویل به انبار", "تحویل‌شده به انبار"];
const stages = {
  req: "درخواست کمبود (از تولید)", draft: "پیش‌نویس مدیر", fin: "در انتظار تأیید مالی",
  wait: "در انتظار تحویل به انبار", disc: "مغایرت در ورود", done: "تحویل‌شده به انبار",
};
type Stage = keyof typeof stages;
const legacyStage: Record<BuyStatus, Stage> = { req: "req", ok: "fin", fin: "wait", recv: "done" };
const icons: Partial<Record<Stage, IconName>> = {
  fin: "clock", wait: "truck", disc: "alert", done: "checkCircle",
};
const methods: Record<PurchasePaymentTerm["kind"], string> = {
  cash: "نقد / پیش‌پرداخت", cheque: "چک", delivery: "هنگام تحویل", credit: "واریز بعدی",
};
function stageOf(row: { status: BuyStatus; editorDraft?: true; intakeDiscrepancy?: true }): Stage {
  if (row.intakeDiscrepancy) return "disc";
  if (row.editorDraft) return "draft";
  return legacyStage[row.status];
}
const showDate = (value?: string | null) => value ? toFaDigits(value) : "—";
const toman = (value: number) => invoiceAmount(value) + " تومان";
const hasMoney = (row: BuyListItem | BuyListItemNoMoney): row is BuyListItem => "calc" in row;

function Facts({ entries }: { entries: [string, ReactNode][] }) {
  return <dl>{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function BuyReviewContent({ buy }: { buy: BuyDetail | BuyDetailNoMoney }) {
  const financial = "calc" in buy ? buy : null;
  const agency = buy.kind === "agency";
  const stage = stageOf(buy);
  const stageIndex = stage === "disc" ? 1 : ["fin", "wait", "done"].indexOf(stage);
  const receivedAt = buy.statusLog.find((entry) => entry.toStatus === "recv")?.at;
  const stagesAt = [buy.statusLog.find((entry) => entry.toStatus === "fin")?.at, undefined,
    stage === "done" ? receivedAt ?? buy.lastReceiptAt : undefined];
  const bought = buy.items.map((item) => ({
    ...item, name: item.materialName ?? item.productName ?? item.materialId ?? item.productId ?? "—",
  }));
  const received = new Map<string, { name: string; unit: string; ordered: number; arrived: number }>();
  for (const item of bought) {
    const key = item.materialId ?? item.productId ?? item.id;
    const existing = received.get(key);
    const arrived = buy.receivedByLine ? buy.receivedByLine[item.id] ?? 0 : buy.status === "recv" ? item.qty : 0;
    received.set(key, {
      name: item.name, unit: item.unit || "—", ordered: (existing?.ordered ?? 0) + item.qty,
      arrived: (existing?.arrived ?? 0) + arrived,
    });
  }
  const qty = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });
  return <>
    <ol className="buy-review-path">
      {steps.map((label, index) => {
        const current = stageIndex === index;
        const done = index < stageIndex;
        return <li key={label} aria-current={current ? "step" : undefined} className={current ? "current" : done ? "done" : ""}>
          <span>{done ? "✓" : toFaDigits(index + 1)}</span><strong>{current ? stages[stage] : label}</strong>
          <small>{current ? "مرحلهٔ فعلی" + (stagesAt[index] ? " · " + invoiceDate(stagesAt[index]) : "")
            : stagesAt[index] ? invoiceDate(stagesAt[index]) : done ? "انجام‌شده" : "در ادامه"}</small>
        </li>;
      })}
    </ol>
    <div className="buy-review-grid">
      <section className="buy-review-card"><h3>مشخصات خرید</h3>
        <Facts entries={[
          ["شماره خرید", <bdi key="doc-number">{buy.invoiceNumber ?? buy.id}</bdi>],
          [agency ? "نمایندگی" : "تأمین‌کننده", buy.supplierName ?? "—"],
          ["نوع خرید", kinds[buy.kind]], ["مرحله", stages[stage]],
          ["تاریخ خرید", showDate(buy.purchaseDate ?? buy.createdAt)],
          ...(buy.archivedAt ? [["تاریخ بایگانی", invoiceDate(buy.archivedAt)] as [string, ReactNode]] : []),
        ]} />
      </section>
      <section className="buy-review-card"><h3>اقلام خرید</h3>
        <PurchaseTable headers={["قلم", "مقدار", "واحد", ...(financial ? ["قیمت خرید واحد", ...(agency ? ["قیمت فروش واحد"] : []), "مبلغ"] : [])]}
          rows={bought.map((item) => ({ key: item.id, cells: [
            item.name, qty.format(item.qty), item.unit || "—",
            ...("price" in item ? [invoiceAmount(item.price), ...(agency ? [typeof item.salePrice === "number" ? invoiceAmount(item.salePrice) : "تعیین نشده"] : []),
              invoiceAmount(Math.round(item.price * item.qty))] : []),
          ] }))} />
        {financial && <p className="buy-summary"><strong>جمع خرید {toman(financial.calc.total)}</strong></p>}
      </section>
      {financial && <section className="buy-review-card"><h3>برنامهٔ پرداخت</h3>
        {financial.paymentPlan?.length ? <PurchaseTable headers={["روش", "مبلغ", "موعد", "توضیح"]}
          rows={financial.paymentPlan.map((row, index) => ({ key: index, cells: [
            methods[row.kind], invoiceAmount(row.amount),
            row.kind === "delivery" ? "هنگام تحویل" : row.due ? showDate(row.due) : row.kind === "cash" ? "هنگام تأیید" : "—",
            row.note || "—",
          ] }))} /> : <p className="hint">برنامهٔ پرداخت ثبت نشده است.</p>}
        {financial.calc.paid > 0 && <Facts entries={[
          ["پرداخت ثبت‌شده", toman(financial.calc.paid)], ["مانده", toman(Math.max(0, financial.calc.total - financial.calc.paid))],
        ]} />}
      </section>}
      <section className="buy-review-card"><h3>تحویل به انبار</h3>
        <Facts entries={[["وضعیت", stages[stage]], ["موعد تحویل", showDate(buy.deliveryDue)], ["آخرین دریافت", invoiceDate(receivedAt ?? buy.lastReceiptAt)]]} />
        <PurchaseTable headers={["قلم", "سفارش", "دریافت‌شده", "باقی‌مانده"]}
          rows={[...received].map(([key, item]) => ({ key, cells: [
            item.name, qty.format(item.ordered) + " " + item.unit, qty.format(item.arrived),
            qty.format(Math.max(0, item.ordered - item.arrived)),
          ] }))} />
      </section>
    </div>
    {buy.note && <p className="hint">توضیحات · {buy.note}</p>}
  </>;
}

function BuyReview({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useBuyDetailQuery(id, "review");
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="wide buy-review" id="details" onClose={onClose} aria-labelledby="buy-review-title">
    <header className="dialog-head" data-current-buy={id}>
      <h2 id="buy-review-title">بررسی خرید <bdi>{query.data?.invoiceNumber ?? id}</bdi></h2>
      <button type="button" className="btn subtle" data-close="" aria-label="بستن" onClick={() => dialog.current?.close()}>×</button>
    </header>
    <div className="dialog-body">
      {query.isPending ? <LoadingState label="در حال بارگذاری خرید…" />
        : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          : <BuyReviewContent buy={query.data} />}
    </div>
    <footer className="dialog-actions"><button className="btn primary" type="button" data-close="" onClick={() => dialog.current?.close()}>بستن</button></footer>
  </dialog>;
}

export function ManagementBuys({ reviewId, canCreate, canApprove }: { reviewId?: string; canCreate: boolean; canApprove: boolean }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [archive, setArchive] = useState(false);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [kind, setKind] = useState("");
  const [selected, setSelected] = useState<string | null>(reviewId ?? null);
  const newBuy = searchParams.has("new") && canCreate;
  const editId = canCreate ? searchParams.get("id") : null;
  const editing = useBuyDetailQuery(editId);
  const query = useBuysQuery({ archive: archive ? "archived" : "active", status: null, supplierId: null, q: "", page: 1, pageSize: 200 });
  const all = query.data?.items ?? [];
  const stageOptions = [...new Set(all.map(stageOf))];
  const activeStage = stageOptions.includes(stage as Stage) ? stage : "";
  const needle = normalizeInvoiceSearch(q);
  const rows = all.filter((row) => (!activeStage || stageOf(row) === activeStage) && (!kind || row.kind === kind)
    && (!needle || [row.id, row.invoiceNumber, row.supplierName].some((field) => field && normalizeInvoiceSearch(field).includes(needle))));
  const clear = () => { setQ(""); setStage(""); setKind(""); };

  if (editId && editing.isPending) return <LoadingState label="در حال بارگذاری خرید…" />;
  if (editId && editing.isError) return <ErrorState message={editing.error.message} onRetry={() => void editing.refetch()} />;
  if (newBuy || editId) {
    const buy = editing.data;
    if (buy && (buy.status !== "req" || !("calc" in buy))) {
      return <div className="purchase-editor"><p className="error">ویرایش این خرید امکان‌پذیر نیست.</p>
        <Link className="buy-back" href="/buys">‹ بازگشت به خریدها</Link></div>;
    }
    return <PurchaseEditor key={editId ?? "new"} buy={buy ?? null} canApprove={canApprove} />;
  }
  return <div className="purchase-list-page">
    <header className="page-head"><h1>خریدها</h1>
      {canCreate && <Link className="btn primary" href="/buys?new=1">&#xFF0B; ثبت خرید</Link>}
    </header>
    <div className="buy-list-tabs" role="group" aria-label="فهرست خریدها">
      <button className="btn" type="button" data-archive="false" aria-pressed={!archive} onClick={() => setArchive(false)}>خریدهای در جریان</button>
      <button className="btn" type="button" data-archive="true" aria-pressed={archive} onClick={() => setArchive(true)}>خریدهای بایگانی‌شده</button>
    </div>
    <div className="buy-list-tools">
      <div className="buy-list-search"><Icon name="search" /><input type="search" id="buy-query" aria-label="شماره خرید یا نام طرف خرید" placeholder="شماره خرید یا نام طرف خرید" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <label>مرحله<select id="buy-stage" value={activeStage} onChange={(e) => setStage(e.target.value)}>
        <option value="">همه مراحل</option>
        {stageOptions.map((value) => <option key={value} value={value}>{stages[value]}</option>)}
      </select></label>
      <label>نوع خرید<select id="buy-filter-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="">همه انواع</option>
        {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={clear}>پاک کردن فیلترها</button>
    </div>
    <div id="buy-list-results" aria-live="polite">
      {query.isPending ? <LoadingState label="در حال بارگذاری خریدها…" />
        : query.isError ? <><p className="error">دریافت خریدها انجام نشد.</p><button type="button" className="btn" onClick={() => void query.refetch()}>تلاش دوباره</button></>
          : rows.length ? <PurchaseTable headers={["شماره خرید", "طرف خرید", "نوع خرید", "تاریخ خرید", "مبلغ کل (تومان)", archive ? "تاریخ بایگانی" : "مرحلهٔ فعلی", "اقدام"]}
            rows={rows.map((row) => {
              const stage = stageOf(row);
              const icon = icons[stage];
              return { key: row.id, cells: [
                <bdi key="number">{row.invoiceNumber ?? row.id}</bdi>, row.supplierName ?? "—", kinds[row.kind], showDate(row.purchaseDate ?? row.createdAt),
                hasMoney(row) ? invoiceAmount(row.calc.total) : "—",
                archive ? invoiceDate(row.archivedAt)
                  : <span key="status" className={`pill buy-stage-${stage}`}>{icon && <Icon name={icon} />}{stages[stage]}</span>,
                <div className="actions" key="actions">
                  <button className="btn" type="button" data-review-buy={row.id} onClick={() => setSelected(row.id)}>بررسی</button>
                  {!archive && row.status === "req" && canCreate && <Link className="buy-back" href={`/buys?id=${encodeURIComponent(row.id)}`}>ادامه ثبت</Link>}
                </div>,
              ] };
            })} />
            : <p className="empty-state">{all.length ? "خریدی با این جست‌وجو و فیلترها پیدا نشد."
              : archive ? "خرید بایگانی‌شده‌ای وجود ندارد." : "خریدی در جریان نیست."}</p>}
    </div>
    {selected && <BuyReview key={selected} id={selected} onClose={() => {
      setSelected(null);
      if (reviewId) router.replace("/buys");
    }} />}
  </div>;
}
