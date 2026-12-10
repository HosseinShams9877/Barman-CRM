"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { ErrorState, LoadingState } from "@components/feedback";
import { addDays, addMonths, formatJalaliIso, instantToJalaliIso, parseJalali } from "@core/calendar";
import { toEnDigits, toFaDigits, tomanToRial } from "@core/formatting";
import { invoiceAmount, normalizeInvoiceSearch } from "@modules/orders/lib/invoiceDisplay";
import { useCatalogMaterialsQuery, useCatalogProductsQuery } from "@modules/inventory/hooks/useCatalog";
import type { BuyKind } from "../constants";
import { useCreateBuyMutation, useUpdateBuyMutation } from "../hooks/useBuyMutations";
import { useSuppliersQuery } from "../hooks/useSuppliers";
import type { PurchaseDraft } from "../schemas/buy.schema";
import type { BuyDetail, PurchasePaymentTerm } from "../types/buy.types";
import { Icon } from "@components/ui/Icon";
import { PurchaseTable } from "./PurchaseTable";

const kinds = { raw: "مواد اولیه", agency: "محصولات نمایندگی" };
const methods = { cash: "نقد / پیش‌پرداخت", cheque: "چک", delivery: "هنگام تحویل", credit: "واریز بعدی" };
const timings = [["15d", "۱۵ روز"], ["1m", "۱ ماه"], ["2m", "۲ ماه"]] as const;
type Timing = typeof timings[number][0];
type Setting = PurchaseDraft["settings"];
const presets = [
  { id: "cash", title: "نقد کامل", description: "۱۰۰٪ هنگام تأیید", pre: 100, rest: "cheque", count: 1 },
  { id: "half", title: "نصف نقد، نصف چک", description: "۵۰٪ نقد · ۱ چک یک‌ماهه", pre: 50, rest: "cheque", count: 1 },
  { id: "three", title: "پیش‌پرداخت + ۳ چک", description: "۳۰٪ نقد · ۳ چک ماهانه", pre: 30, rest: "cheque", count: 3 },
  { id: "delivery", title: "نصف الان، نصف تحویل", description: "۵۰٪ نقد · ۵۰٪ هنگام تحویل", pre: 50, rest: "delivery", count: 1 },
] as const;
const initial: Setting = { preset: "three", pre: 30, rest: "cheque", count: 3, first: "1m", gap: "1m" };
type Item = { id: string; name: string; code: string; unit: string };
type Line = PurchaseDraft["lines"][number] & { key: number | string };
type PlanText = Omit<PurchasePaymentTerm, "amount"> & { amount: string };
const blank = (key: number): Line => ({ key, item: "", qty: "", price: "", salePrice: "" });
const formNumber = (value: string) => Number(toEnDigits(value).replace(/[,٬،\s]/g, "").replace(/٫/g, "."));
const amount = (value: string) => Number.isSafeInteger(formNumber(value)) ? tomanToRial(formNumber(value)) : 0;
const quantity = (value: string) => Number.isFinite(formNumber(value)) ? formNumber(value) : 0;
const money = (rial: number) => invoiceAmount(rial) + " تومان";

function automaticPlan(total: number, date: string, settings: Setting, custom: string): PlanText[] {
  const rows: PlanText[] = [];
  const advance = settings.pre === "custom" ? amount(custom) : Math.round(total * settings.pre / 1000) * 10;
  const remainder = total - advance;
  if (advance > 0) rows.push({ kind: "cash", amount: invoiceAmount(advance), due: null, note: remainder > 0 ? "پیش‌پرداخت" : "پرداخت کامل" });
  if (remainder <= 0) return rows;
  if (settings.rest !== "cheque") return [...rows, { kind: settings.rest, amount: invoiceAmount(remainder), due: null, note: "" }];
  const offset = (from: NonNullable<ReturnType<typeof parseJalali>>, timing: Timing, count = 1) =>
    timing === "15d" ? addDays(from, count * 15) : addMonths(from, count * Number(timing[0]));
  const start = parseJalali(date);
  const first = start ? offset(start, settings.first) : null;
  const share = Math.floor(remainder / settings.count / 10) * 10;
  for (let index = 0; index < settings.count; index++) {
    const value = index === settings.count - 1 ? remainder - index * share : share;
    rows.push({ kind: "cheque", amount: invoiceAmount(value), due: first ? formatJalaliIso(offset(first, settings.gap, index)) : null,
      note: `چک ${toFaDigits(index + 1)}` });
  }
  return rows;
}

function ItemPicker({ items, value, disabled, onPick, row }: { items: Item[]; value: string; disabled: boolean; onPick: (value: string) => void; row: number }) {
  const [query, setQuery] = useState<string | null>(null);
  const selected = items.find((item) => item.id === value);
  const shown = selected ? selected.name + " · " + selected.code : "";
  const matches = items.filter((item) => normalizeInvoiceSearch(item.name + " " + item.code).includes(normalizeInvoiceSearch(query ?? "")));
  const pick = (id: string) => { onPick(id); setQuery(null); };
  return <div className="buy-item-picker" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setQuery(null);
  }}>
    <input type="search" role="combobox" aria-autocomplete="list" data-item-search={row} aria-label="جست‌وجو و انتخاب قلم" aria-expanded={query !== null}
      aria-controls={`item-results-${row}`} autoComplete="off" disabled={disabled} value={query ?? shown}
      placeholder={disabled ? "ابتدا طرف خرید را انتخاب کنید" : "جست‌وجوی نام یا کد"}
      onFocus={(event) => { setQuery(""); event.currentTarget.select(); }} onChange={(event) => setQuery(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setQuery(null);
        if (query === null || (event.key !== "Enter" && event.key !== "ArrowDown")) return;
        event.preventDefault();
        if (event.key === "Enter" && matches[0]) pick(matches[0].id);
        if (event.key === "ArrowDown") event.currentTarget.parentElement?.querySelector("button")?.focus();
      }} />
    <div role="listbox" aria-label="اقلام خرید" className="buy-item-results" id={`item-results-${row}`} hidden={query === null}>
      {matches.length ? matches.map((item) => <button type="button" role="option" aria-selected={item.id === value} key={item.id} data-pick-item={item.id} onClick={() => pick(item.id)}>
        <b>{item.name}</b><bdi>{item.code}</bdi></button>) : <p>قلمی با این جست‌وجو پیدا نشد.</p>}
    </div>
  </div>;
}

function DeleteRow({ index, onClick }: { index: number; onClick: () => void }) {
  return <button type="button" className="btn subtle" aria-label={`حذف ردیف ${toFaDigits(index + 1)}`} onClick={onClick}>
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v7m4-7v7" />
    </svg>
  </button>;
}

export function PurchaseEditor({ buy, canApprove }: { buy: BuyDetail | null; canApprove: boolean }) {
  const router = useRouter();
  const suppliers = useSuppliersQuery(true);
  const materials = useCatalogMaterialsQuery();
  const products = useCatalogProductsQuery();
  const create = useCreateBuyMutation();
  const update = useUpdateBuyMutation();
  const [kind, setKind] = useState<BuyKind>(buy?.kind ?? "raw");
  const [supplierId, setSupplier] = useState(buy?.supplierId ?? "");
  const [date, setDate] = useState(() => buy?.purchaseDate ?? buy?.createdAt ?? instantToJalaliIso(Date.now()));
  const [dateCleared, setDateCleared] = useState(false);
  const [note, setNote] = useState(buy?.note ?? "");
  const [nextKey, setNextKey] = useState((buy?.draft?.lines.length ?? 0) + 1);
  const [lines, setLines] = useState<Line[]>(() => {
    if (buy?.draft) return buy.draft.lines.map((line, key) => ({ ...line, key }));
    return buy?.items.length ? buy.items.map((row) => ({
      key: row.id, item: row.materialId ?? row.productId ?? "", qty: toFaDigits(row.qty),
      price: invoiceAmount(row.price), salePrice: typeof row.salePrice === "number" ? invoiceAmount(row.salePrice) : "",
    })) : [blank(0)];
  });
  const [settings, setSettings] = useState(() => buy?.draft?.settings ?? initial);
  const [custom, setCustom] = useState(buy?.draft?.custom ?? "");
  const [manual, setManual] = useState<PlanText[] | null>(() => {
    if (buy?.draft) return buy.draft.manual;
    return buy?.paymentPlan ? buy.paymentPlan.map((row) => ({ ...row, amount: invoiceAmount(row.amount) })) : null;
  });
  const [error, setError] = useState("");
  const choices = (suppliers.data ?? []).filter((supplier) => supplier.kind === kind);
  const catalog = (kind === "agency" ? products.data?.items.filter((product) => product.line === "agency") : materials.data?.items) ?? [];
  const allowed = new Set(choices.find((supplier) => supplier.id === supplierId)?.itemIds ?? []);
  const available = catalog.filter((item) => allowed.has(item.id));
  const total = lines.reduce((sum, line) => sum + Math.round(quantity(line.qty) * amount(line.price)), buy?.calc.sideCostsTotal ?? 0);
  const plan = manual ?? automaticPlan(total, date, settings, custom);
  const difference = total - plan.reduce((sum, row) => sum + amount(row.amount), 0);
  const validLines = total <= 2_147_483_647 && lines.every((line) => allowed.has(line.item)
    && quantity(line.qty) > 0 && quantity(line.qty) <= 1_000_000 && amount(line.price) > 0 && amount(line.price) <= 2_147_483_647
    && Math.round(quantity(line.qty) * amount(line.price)) > 0
    && (kind === "raw" || !line.salePrice || (Number.isSafeInteger(formNumber(line.salePrice))
      && formNumber(line.salePrice) >= 0 && amount(line.salePrice) <= 2_147_483_647)));
  const validPlan = plan.length > 0 && plan.every((row) => amount(row.amount) > 0 &&
    ((!row.due && (row.kind === "cash" || row.kind === "delivery")) || parseJalali(row.due)));
  const problem = !supplierId ? "طرف خرید را انتخاب کنید." : !validLines ? "اطلاعات و قیمت اقلام را کامل کنید."
    : !parseJalali(date) ? "تاریخ خرید معتبر وارد کنید."
      : difference > 0 ? `${money(difference)} هنوز در برنامه پرداخت وارد نشده.`
        : difference < 0 ? `جمع برنامه ${money(-difference)} بیشتر از جمع خرید است.`
          : !validPlan ? "مبلغ و موعد ردیف‌های پرداخت را کامل کنید." : "";
  const busy = create.isPending || update.isPending;
  const changeLine = (index: number, values: Partial<Line>) => setLines(lines.map((line, i) => index === i ? { ...line, ...values } : line));
  const changeTerm = (index: number, values: Partial<PlanText>) => setManual(plan.map((row, i) => index === i ? { ...row, ...values } : row));
  const nextLine = () => { setNextKey(nextKey + 1); return blank(nextKey); };
  const changeContext = (next: BuyKind, supplier: string) => {
    const nextItems = new Set(suppliers.data?.find((item) => item.id === supplier)?.itemIds ?? []);
    const kept = lines.filter((line) => !line.item || (next === kind && nextItems.has(line.item)));
    if (kept.length !== lines.length && !window.confirm("اقلام ناسازگار با انتخاب جدید حذف شوند؟")) return;
    setDateCleared(false);
    setKind(next); setSupplier(supplier); setLines(kept.length ? kept : [nextLine()]);
  };
  const save = (submit: boolean) => {
    setError("");
    if (submit && problem) {
      setError(problem);
      return;
    }
    const draft = submit ? undefined : {
      lines: lines.map(({ item, qty, price, salePrice }) => ({ item, qty, price, salePrice })),
      settings, custom, manual,
    };
    const data = {
      kind, note, submit, draft, purchaseDate: date,
      items: validLines ? lines.map((line) => ({
        ...(kind === "agency" ? { productId: line.item, salePrice: line.salePrice ? amount(line.salePrice) : null } : { materialId: line.item }),
        qty: quantity(line.qty), price: amount(line.price),
      })) : [],
      paymentPlan: validPlan ? plan.map((row) => ({ ...row, amount: amount(row.amount) })) : [],
    };
    const callbacks = { onSuccess: () => router.push("/buys"), onError: (cause: Error) => setError(cause.message) };
    if (buy) update.mutate({ id: buy.id, data: { ...data, supplierId: supplierId || null, rev: buy.rev } }, callbacks);
    else create.mutate({ ...data, supplierId: supplierId || undefined }, callbacks);
  };

  const failed = [suppliers, materials, products].find((query) => query.isError);
  if (failed) return <ErrorState message={failed.error?.message ?? "دریافت اطلاعات خرید انجام نشد."} onRetry={() => void failed.refetch()} />;
  if (suppliers.isPending || materials.isPending || products.isPending) return <LoadingState label="در حال بارگذاری فرم خرید…" />;

  const replacePlan = (next: Setting) => {
    if (manual && !window.confirm("با تغییر الگو یا تنظیمات، ردیف‌های فعلی برنامه پرداخت جایگزین شوند؟")) return;
    setManual(null);
    setSettings(next);
    if (next.preset) setCustom("");
  };
  const setting = <T extends string | number>(label: string, name: string, options: readonly (readonly [T, string])[], value: T, select: (key: T) => void, extra?: React.ReactNode) =>
    <div className="pf-q" role="radiogroup" aria-label={label}><span>{label}</span><div className="ad-row">
      {options.map(([key, text]) => <label className="ad-o" key={key}><input type="radio" name={"buy-" + name} value={key} data-setting={name}
        checked={key === value} onChange={() => select(key)} /><span>{text}</span></label>)}
    </div>{extra}</div>;
  const share = (value: string) => total > 0 ? Math.round(amount(value) * 100 / total) : 0;
  const lastTerm = plan.at(-1);
  const advance = settings.pre === "custom" ? amount(custom) : total * settings.pre / 100;
  const hasRest = settings.pre !== 100 && !(total > 0 && advance >= total);

  return <div className="purchase-editor">
    <header className="page-head"><h1>ثبت خرید {buy && <bdi>{toFaDigits(buy.id)}</bdi>}</h1><Link className="buy-back" href="/buys">‹ بازگشت به خریدها</Link></header>
    <form className="buy-form" noValidate onSubmit={(event) => { event.preventDefault(); if (canApprove) save(true); }}>
      <section className="card buy-info" id="buy-info">
        <div className="buy-choices" aria-label="نوع خرید">
          {Object.entries(kinds).map(([key, label]) => <button type="button" className="btn buy-pill" data-kind={key} key={key}
            aria-pressed={kind === key} onClick={() => { if (key !== kind) changeContext(key as BuyKind, ""); }}>{label}</button>)}
        </div>
        <label>{kind === "agency" ? "نمایندگی" : "تأمین‌کننده"}
          <select id="buy-supplier" value={supplierId} onChange={(event) => changeContext(kind, event.target.value)}>
            <option value="">انتخاب کنید</option>{choices.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
          </select>
        </label>
        <label>تاریخ خرید<JalaliDatePicker id="buy-date" value={dateCleared ? "" : date} onChange={(value) => {
          setDateCleared(!value);
          if (value) setDate(value);
        }} /></label>
      </section>
      <section className="card"><h2>اقلام خرید</h2>
        <div id="buy-items">
          <PurchaseTable headers={[kind === "agency" ? "محصول" : "ماده اولیه", "مقدار", "واحد", "قیمت خرید واحد (تومان)",
            ...(kind === "agency" ? ["قیمت فروش واحد (اختیاری)"] : []), "مبلغ", "حذف"]}
            rows={lines.map((line, i) => ({ key: line.key, cells: [
              <ItemPicker key="item" row={i} items={available} value={line.item} disabled={!supplierId} onPick={(item) => changeLine(i, { item })} />,
              <input key="qty" aria-label="مقدار" inputMode="decimal" value={line.qty} onChange={(event) => changeLine(i, { qty: event.target.value })} />,
              available.find((item) => item.id === line.item)?.unit ?? "—",
              <input key="price" aria-label="قیمت خرید واحد" inputMode="numeric" value={line.price} onChange={(event) => changeLine(i, { price: event.target.value })} />,
              ...(kind === "agency" ? [<input key="sale" aria-label="قیمت فروش واحد" placeholder="بعداً تعیین می‌شود" inputMode="numeric"
                value={line.salePrice} onChange={(event) => changeLine(i, { salePrice: event.target.value })} />] : []),
              <b key="sum">{money(Math.round(quantity(line.qty) * amount(line.price)))}</b>,
              <DeleteRow key="delete" index={i} onClick={() => setLines(lines.length === 1 ? [nextLine()] : lines.filter((_, index) => index !== i))} />,
            ] }))} />
        </div>
        <button type="button" className="btn" data-add-item="" onClick={() => setLines([...lines, nextLine()])}>&#xFF0B; افزودن قلم</button>
      </section>
      <section className="card buy-payment"><h2><span className="buy-payment-icon" aria-hidden="true">✓</span> شیوه پرداخت خرید</h2>
        {/* همان طراحی بخش چک فاکتور فروش (QuotePlanEditor): الگوها، شرایط قرصی و جدول برنامه با نوار سهم. */}
        <div className="pay-plan"><fieldset className="pf-payment" id="buy-quick">
          <legend className="sr-only">شیوه پرداخت خرید</legend>
          <div className="pf-pre">{presets.map(({ id, title, description, pre, rest, count }) => {
            const selected = !manual && settings.preset === id;
            return <button type="button" key={id} className={"pf-pc" + (selected ? " on" : "")} data-preset={id} aria-pressed={selected}
              onClick={() => replacePlan({ ...initial, preset: id, pre, rest, count })}>
              <b>{title}</b><small>{description}</small>
              <span className="pf-mini" aria-hidden="true"><i data-kind="cash" style={{ width: pre + "%" }} />
                <i data-kind={rest} style={{ width: 100 - pre + "%" }} /></span>
            </button>;
          })}</div>
          <div className={"pf-b" + (manual ? " off" : "")}>
            <p className="pf-bt">{settings.preset && !manual ? "یا الگو را کم و زیاد کنید:" : "شرایط دلخواه:"}</p>
            {setting("پیش‌پرداخت نقد", "pre", [...[0, 20, 30, 50, 70, 100].map((value) => [value, value ? toFaDigits(value) + "‏٪" : "ندارد"] as const), ["custom", "مبلغ دلخواه"] as const],
              settings.pre, (pre) => replacePlan({ ...settings, pre: pre as Setting["pre"], preset: "" }),
              settings.pre === "custom" && <input id="buy-custom" className="pf-amt" inputMode="numeric" aria-label="مبلغ پیش‌پرداخت" placeholder="تومان" value={custom} onChange={(event) => setCustom(event.target.value)} />)}
            {hasRest && setting("باقی‌مانده", "rest", [["cheque", "با چک"], ["delivery", "هنگام تحویل"], ["credit", "واریز بعدی"]] as const,
              settings.rest, (rest) => replacePlan({ ...settings, rest, preset: "" }))}
            {hasRest && settings.rest === "cheque" && <>
              {setting("تعداد چک", "count", [1, 2, 3, 4, 5, 6].map((count) => [count, toFaDigits(count)] as const),
                settings.count, (count) => replacePlan({ ...settings, count, preset: "" }))}
              {setting("اولین چک", "first", timings.map(([key, label]) => [key, label + " بعد"] as const), settings.first,
                (first) => replacePlan({ ...settings, first, preset: "" }))}
              {settings.count > 1 && setting("فاصله چک‌ها", "gap", timings.map(([key, label]) => [key, "هر " + label] as const), settings.gap,
                (gap) => replacePlan({ ...settings, gap, preset: "" }))}
              <p className="hint">مبنای موعدها · تاریخ خرید {toFaDigits(date)}</p>
            </>}
            {manual && <p className="pf-man"><Icon name="edit" size="icon-sm" />ردیف‌ها را دستی تغییر داده‌اید.
              <button type="button" className="linkish" data-reset-plan="" onClick={() => setManual(null)}>برگرداندن به حالت خودکار</button>
            </p>}
          </div>
          <div className="pf-res">
            <div className="pf-rh"><b>برنامه پرداخت</b><small>برای تغییر دستی، هر ردیف را مستقیم ویرایش کنید</small></div>
            {plan.length > 0 && <div className="pf-bar" aria-hidden="true">{plan.map((row, index) =>
              <i key={index} data-kind={row.kind} style={{ width: Math.max(2, share(row.amount)) + "%" }} title={methods[row.kind]} />)}</div>}
            <div className="table-wrap" id="buy-rows">
              {plan.length ? <table className="tbl os-plan quote-payment">
                <colgroup><col className="quote-index" /><col className="quote-kind" /><col className="quote-amount" />
                  <col className="quote-share" /><col className="quote-due" /><col /><col className="quote-remove" /></colgroup>
                <thead><tr>{["#", "نوع", "مبلغ (تومان)", "سهم", "موعد", "توضیح", ""].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{plan.map((row, i) => {
                  const number = toFaDigits(i + 1);
                  return <tr key={i}>
                    <td><span className="pf-k" data-kind={row.kind}>{number}</span></td>
                    <td><select aria-label={"نوع پرداخت ردیف " + number} value={row.kind} onChange={(event) => {
                      const kind = event.target.value as PlanText["kind"];
                      changeTerm(i, { kind, ...(kind === "delivery" ? { due: null } : {}) });
                    }}>{Object.entries(methods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></td>
                    <td><input aria-label={"مبلغ پرداخت ردیف " + number} inputMode="numeric" value={row.amount} onChange={(event) => changeTerm(i, { amount: event.target.value })} /></td>
                    <td className="muted">{total ? toFaDigits(share(row.amount)) + "‏٪" : "—"}</td>
                    <td className="quote-date-cell">{row.kind === "delivery" ? "هنگام تحویل" : <JalaliDatePicker id={`buy-due-${i}`} label={"موعد پرداخت ردیف " + number}
                      value={row.due ?? ""} placeholder={row.kind === "cash" ? "هنگام تأیید" : "انتخاب تاریخ"} onChange={(due) => changeTerm(i, { due: due || null })} />}</td>
                    <td><textarea className="quote-payment-note" rows={2} aria-label={"توضیح پرداخت ردیف " + number} value={row.note}
                      onChange={(event) => changeTerm(i, { note: event.target.value })} /></td>
                    <td><button type="button" className="icon-btn" aria-label={`حذف ردیف ${number}`} onClick={() => setManual(plan.filter((_, index) => i !== index))}>
                      <Icon name="x" size="icon-sm" /></button></td>
                  </tr>;
                })}</tbody>
              </table> : <p className="empty-state">پس از ورود مبلغ خرید، برنامهٔ پرداخت اینجا نمایش داده می‌شود.</p>}
            </div>
            <button type="button" className="btn" data-add-payment="" onClick={() => setManual([...plan, { kind: "cash", amount: "", due: null, note: "" }])}>&#xFF0B; افزودن ردیف</button>
            {plan.length > 0 && <p id="buy-summary" aria-live="polite" className={"os-plsum " + (difference === 0 ? "ok" : "bad")}>
              <Icon name={difference === 0 ? "checkCircle" : "alert"} size="icon-sm" />
              {difference === 0 ? `جمع ردیف‌ها با جمع خرید (${money(total)}) برابر است.`
                : <>جمع برنامه {money(total - difference)} است؛ {money(Math.abs(difference))} {difference > 0 ? "کم است" : "زیاد است"}
                  {lastTerm && <button type="button" className="linkish" data-plan-fix="" disabled={amount(lastTerm.amount) + difference <= 0}
                    onClick={() => changeTerm(plan.length - 1, { amount: invoiceAmount(amount(lastTerm.amount) + difference) })}>درست کن</button>}</>}
            </p>}
          </div>
        </fieldset></div>
      </section>
      <details className="buy-note"><summary>توضیحات برای مالی (اختیاری)</summary><textarea id="buy-note" aria-label="توضیحات برای مالی" rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></details>
      <p id="buy-requirements" className="hint">{problem}</p>
      {error && <p id="buy-error" role="alert">{error}</p>}
      <div className="buy-footer"><strong id="buy-total">جمع خرید: {money(total)}</strong><div className="actions">
        <button type="button" className="btn" data-save="" disabled={busy} onClick={() => save(false)}>ذخیره پیش‌نویس</button>
        {canApprove && <button type="submit" className="btn primary" disabled={busy || Boolean(problem)}>تأیید و ارسال برای مالی</button>}
      </div></div>
    </form>
  </div>;
}
