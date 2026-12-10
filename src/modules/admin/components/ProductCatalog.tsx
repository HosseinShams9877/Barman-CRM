"use client";

import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toEnDigits, toFaDigits } from "@core/formatting";
import type { ProductAdminRow, ProductCatalogResult } from "../services/catalog.service";
import { useProductCatalogQuery } from "../hooks/useAdmin";
import { ProductEditor } from "./ProductEditor";
import { MaterialCatalog } from "./MaterialCatalog";

const lines = [["prod", "محصولات تولیدی"], ["agency", "محصولات نمایندگی"]] as const;
export type CatalogLine = (typeof lines)[number][0];
const columns = ["محصول", "کد", "دسته‌بندی", "واحد فروش", "قیمت فروش (تومان)", "موجودی قابل فروش", "جزئیات"];
const optionColumns = ["رنگ یا مدل", "کد گزینه", "قیمت هر واحد (تومان)", "موجودی قابل فروش"];
const searchLabel = "جست‌وجوی نام یا کد محصول";
const money = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const quantity = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });
const emptyFilter = { query: "", category: "", stock: "" };
export type CatalogFilter = typeof emptyFilter;

export function normalizeCatalogSearch(value: string) {
  return toEnDigits(value).toLowerCase().trim().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, "").replace(/[–—−]/g, "-");
}

export function catalogMoney(rial: number) {
  return money.format(Math.round(rial / 10));
}

function priceText(price: number | null | undefined) {
  return price === null || price === undefined ? "قیمت ثبت نشده" : catalogMoney(price);
}

function stockText(stock: number | null, unit: string) {
  if (stock === null) return <span className="muted">موجودی نامشخص</span>;
  if (stock === 0) return <span className="pill amber">ناموجود</span>;
  return <strong>{quantity.format(stock)} {unit}</strong>;
}

function productInfo(product: ProductAdminRow, stockById: Record<string, number>) {
  const stockFor = (id?: string) => {
    const available = id ? stockById[id] : undefined;
    return typeof available === "number" && Number.isFinite(available) && available >= 0 ? available : null;
  };
  const options = product.variants?.length
    ? product.variants.map((option) => ({
        id: option.id, name: option.name || option.color || option.model, code: option.code,
        unit: option.unit || product.unit, price: option.price ?? product.price,
        stock: option.id !== product.id ? stockFor(option.id) : null,
      }))
    : product.colors.map((color) => ({
        id: undefined, name: color, code: undefined, unit: product.unit, price: product.price, stock: null,
      }));
  const units = new Set(options.map((option) => option.unit));
  const distinct = new Set(options.map((option) => option.id));
  const canSum = options.length > 0 && units.size === 1 && distinct.size === options.length
    && options.every((option) => option.id && option.stock !== null);
  const stock = units.size > 1 ? null : canSum
    ? options.reduce((sum, option) => sum + (option.stock ?? 0), 0)
    : stockFor(product.id);
  const unit = units.size > 1 ? "" : options[0]?.unit || product.unit;
  const prices = options.flatMap((option) => option.price === undefined ? [] : [option.price]);
  let price = priceText(product.variants?.length ? null : product.price);
  if (prices.length && prices.length === options.length) {
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    price = min === max ? catalogMoney(min) : `${catalogMoney(min)} تا ${catalogMoney(max)}`;
  }
  return { product, options, stock, unit, price };
}

export function CatalogTable({ headers, rows }: { headers: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return <table className="data-table product-table">
    <thead><tr>{headers.map((label) => <th key={label} scope="col" data-label={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, cells }) => <tr key={key}>{cells.map((cell, index) => (
      <td key={headers[index]} data-label={headers[index]}><div>{cell}</div></td>
    ))}</tr>)}</tbody>
  </table>;
}

function ProductDetails({ info, fields, onClose }: {
  info: ReturnType<typeof productInfo>;
  fields: ProductCatalogResult["fields"];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const { product, options, price, stock, unit } = info;
  const facts = [
    ["کد", toFaDigits(product.code || "—")],
    ["دسته‌بندی", product.category || "—"],
    ["واحد فروش", unit || "طبق گزینه"],
    ...(product.brand ? [["برند", product.brand]] : []),
  ];
  return <dialog id="details" ref={dialog} aria-labelledby="dialog-title" onClose={onClose}>
    <div className="dialog-head"><h2 id="dialog-title">{product.name}</h2>
      <button className="btn subtle" type="button" data-close="" aria-label="بستن" onClick={() => dialog.current?.close()}>×</button>
    </div>
    <div className="dialog-body">
      <dl className="product-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="product-summary"><span>قیمت فروش <strong>{price}</strong></span><span>موجودی قابل فروش {stockText(stock, unit)}</span></div>
      {options.length > 0 && <CatalogTable headers={optionColumns} rows={options.map((option, index) => ({
        key: String(index),
        cells: [option.name || "—", toFaDigits(option.code || "—"),
          priceText(option.price) + (option.price !== undefined && option.unit ? ` / ${option.unit}` : ""),
          stockText(option.stock, option.unit)],
      }))} />}
      {fields.filter((field) => (field.line === "all" || field.line === product.line) && product.customFields?.[field.id])
        .map((field) => <p className="hint" key={field.id}>{field.title} · {product.customFields?.[field.id]}</p>)}
      {product.specs?.trim() && <p className="hint">{product.specs}</p>}
    </div>
  </dialog>;
}

export function ProductCatalog({ canEdit, title, showMaterials = false, canEditMaterials = false, initialLine = "prod" }: {
  canEdit: boolean; title?: string; showMaterials?: boolean; canEditMaterials?: boolean; initialLine?: CatalogLine | "raw";
}) {
  const query = useProductCatalogQuery();
  const search = useRef<HTMLInputElement>(null);
  const scroll = useRef({ prod: 0, agency: 0, raw: 0 });
  const restoreScroll = useRef(false);
  const [line, setLine] = useState<CatalogLine | "raw">(initialLine === "raw" && !showMaterials ? "prod" : initialLine);
  const [filters, setFilters] = useState({ prod: emptyFilter, agency: emptyFilter, raw: emptyFilter });
  const [productLine, setProductLine] = useState<CatalogLine>("prod");
  const [details, setDetails] = useState<ProductAdminRow | null>(null);
  const [editor, setEditor] = useState<{ product: ProductAdminRow | null } | null>(null);
  useLayoutEffect(() => {
    if (restoreScroll.current) window.scrollTo(0, scroll.current[line]);
    restoreScroll.current = false;
  }, [line]);

  const data = query.data;
  const filter = filters[line];
  const items = (data?.items ?? []).filter((product) => product.line === line && (canEdit || product.active));
  const categories = [...new Set(items.map(({ category }) => category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const needle = normalizeCatalogSearch(filter.query);
  const visible = items.filter((product) =>
    (!needle || normalizeCatalogSearch(product.name).includes(needle) || normalizeCatalogSearch(product.code).includes(needle))
    && (!filter.category || filter.category === product.category))
    .map((product) => productInfo(product, data?.stock ?? {}))
    .filter(({ stock }) => !filter.stock || (filter.stock === "available" ? stock !== null && stock > 0 : stock === 0));
  const updateFilter = (change: Partial<typeof filter>) => {
    setFilters((current) => ({ ...current, [line]: { ...current[line], ...change } }));
  };
  const tabs = showMaterials ? [...lines, ["raw", "مواد اولیه"] as const] : lines;
  const addLabel = productLine === "agency" ? "\uFF0B افزودن کالای نمایندگی" : "\uFF0B افزودن کالای تولیدی";

  return <div className="demo-products" data-section="products">
    {title && <div className="page-head"><div className="title-group"><h1>{title}</h1><p className="date" id="today" /></div></div>}
    <section className="product-catalog">
      <div className="product-tabs" role="group" aria-label="خط محصول">{tabs.map(([key, label]) => (
        <button type="button" className="btn subtle" data-line={key} aria-pressed={line === key} key={key}
          onClick={() => {
            if (key === line) return;
            scroll.current[line] = window.scrollY;
            restoreScroll.current = true;
            if (key !== "raw") setProductLine(key);
            setLine(key);
          }}>{label}</button>
      ))}</div>
      {line === "raw" ? <MaterialCatalog canEdit={canEditMaterials} embedded controls={{ filter, updateFilter }} addLabel={addLabel} /> : <>
      <div className={canEdit ? "product-filters product-filters-add" : "product-filters"}>
        <input ref={search} type="search" id="product-query" aria-label={searchLabel} placeholder={searchLabel}
          value={filter.query} onChange={(event) => updateFilter({ query: event.target.value })} />
        <label>دسته‌بندی<select id="product-category" value={filter.category}
          onChange={(event) => updateFilter({ category: event.target.value })}>
          <option value="">همه دسته‌بندی‌ها</option>
          {categories.map((category) => <option value={category} key={category}>{category}</option>)}
        </select></label>
        <label>موجودی<select id="product-stock" value={filter.stock} onChange={(event) => updateFilter({ stock: event.target.value })}>
          <option value="">همه</option><option value="available">موجود</option><option value="empty">ناموجود</option>
        </select></label>
        {canEdit && <button type="button" className="btn primary" data-admin-new="" onClick={() => setEditor({ product: null })}>
          {addLabel}
        </button>}
        <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={() => updateFilter(emptyFilter)}>پاک کردن فیلترها</button>
      </div>
      <div id="product-results" aria-live="polite">
        {query.isPending ? <p className="product-empty">در حال بارگذاری محصولات…</p>
          : query.isError ? <div className="product-empty error">دریافت محصولات انجام نشد. <button className="btn subtle" data-retry="" type="button" onClick={() => void query.refetch()}>تلاش دوباره</button></div>
            : visible.length ? <CatalogTable headers={canEdit ? [...columns, "وضعیت", "اقدام"] : columns} rows={visible.map(({ product, unit, price, stock }, index) => ({
              key: product.id,
              cells: [
                <Fragment key="name"><strong>{product.name}</strong>{line === "agency" && product.brand && <small className="muted">{product.brand}</small>}</Fragment>,
                <bdi key="code">{toFaDigits(product.code || "—")}</bdi>, product.category || "—", unit || "طبق گزینه",
                <strong key="price">{price}</strong>, stockText(stock, unit),
                <button key="details" type="button" className="product-link" data-details={index} aria-label={`مشاهده ${product.name}`} onClick={() => setDetails(product)}>مشاهده</button>,
                ...(canEdit ? [product.active ? "فعال" : "غیرفعال",
                  <button key="edit" className="btn subtle" data-admin-edit={product.id} onClick={() => setEditor({ product })}>ویرایش</button>] : []),
              ],
            }))} />
              : items.length ? <div className="product-empty">محصولی با این جست‌وجو پیدا نشد. <button className="btn subtle" data-reset="" type="button" onClick={() => { updateFilter(emptyFilter); search.current?.focus(); }}>پاک کردن فیلترها</button></div>
                : <p className="product-empty">محصولی در این گروه ثبت نشده</p>}
      </div>
      </>}
    </section>
    {details && <ProductDetails info={productInfo(details, data?.stock ?? {})} fields={data?.fields ?? []} onClose={() => setDetails(null)} />}
    {canEdit && editor && data && line !== "raw" && createPortal(<ProductEditor line={line} product={editor.product} catalog={data} onClose={() => setEditor(null)} />, document.body)}
  </div>;
}
