"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toEnDigits } from "@core/formatting";
import { useAdminMaterialsQuery, useAdminProductsQuery, useBomQuery, useSaveBomMutation } from "../hooks/useAdmin";
import { formulaInputQuantity, formulaUnits, quantityInMaterialUnit } from "../lib/bom";
import type { BomResult } from "../services/bom.service";
import type { MaterialAdminRow, ProductAdminRow } from "../services/catalog.service";
import { catalogMoney } from "./ProductCatalog";

const listHeaders = ["محصول", "واحد مبنا", "تعداد مواد", "هزینهٔ مواد هر واحد", "وضعیت فرمول", "اقدام"];
const editorHeaders = ["ماده اولیه", "مقدار مصرف", "واحد", "نرخ مبنا", "هزینهٔ ردیف", "حذف"];
const invalidRows = "مواد بدون تکرار و مقدار مثبت را وارد کنید.";
const quantity = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 6 });
const normalize = (value: string) => toEnDigits(value).trim().toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک");
const money = (rial: number | undefined) => rial === undefined ? "نرخ ثبت نشده" : `${catalogMoney(rial)} تومان`;
const catalogOrder = (first: { createdAt?: number; code: string }, second: { createdAt?: number; code: string }) =>
  (first.createdAt ?? 0) - (second.createdAt ?? 0) || first.code.localeCompare(second.code);

function ProductionTable({ headers, rows }: { headers: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return <table className="data-table production-table">
    <thead><tr>{headers.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, cells }) => <tr key={key}>{cells.map((cell, index) => (
      <td data-label={headers[index]} key={headers[index]}>{cell}</td>
    ))}</tr>)}</tbody>
  </table>;
}

type Draft = { key: string; materialId: string; inputQty: string; inputUnit: string };

function emptyRow(): Draft {
  return { key: crypto.randomUUID(), materialId: "", inputQty: "", inputUnit: "" };
}

function FormulaDialog({ product, bom, materials, canEdit, onClose }: {
  product: ProductAdminRow;
  bom: BomResult;
  materials: MaterialAdminRow[];
  canEdit: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Draft[]>(() => bom.items.length ? bom.items.map((item) => ({
    key: item.materialId, materialId: item.materialId, inputQty: quantity.format(item.inputQty), inputUnit: item.inputUnit,
  })) : [emptyRow()]);
  const save = useSaveBomMutation();
  const byId = new Map(materials.map((item) => [item.id, item]));
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  const values = rows.map((row) => {
    const material = byId.get(row.materialId);
    const inputQty = formulaInputQuantity(toEnDigits(row.inputQty));
    const units = material ? formulaUnits(material.unit) : [];
    const inputUnit = units.includes(row.inputUnit) ? row.inputUnit : units[0] ?? "";
    const qty = material ? quantityInMaterialUnit(inputQty, inputUnit, material.unit) : NaN;
    return { row, material, inputQty, inputUnit, qty, units };
  });
  const update = (key: string, fields: Partial<Draft>) => setRows((previous) => previous.map((row) => row.key === key ? { ...row, ...fields } : row));
  const costs = values.map(({ material, qty }) => Number.isFinite(qty) && material?.price !== undefined ? Math.round(material.price * qty / 10) * 10 : undefined);
  const total = costs.every((cost) => cost !== undefined) ? costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0) : undefined;
  const unit = product.unit || "مترمربع";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || save.isPending) return;
    if (!values.length || values.some(({ material, qty }) => !material || !Number.isFinite(qty) || qty <= 0)
      || new Set(rows.map(({ materialId }) => materialId)).size !== rows.length) {
      setError(invalidRows);
      return;
    }
    setError("");
    try {
      await save.mutateAsync({ productId: product.id, data: {
        version: bom.version,
        items: values.map(({ row, inputQty, inputUnit }) => ({ materialId: row.materialId, inputQty, inputUnit })),
      } });
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "ذخیره انجام نشد.");
    }
  }

  return <dialog id="formula-dialog" data-catalog-editor="" ref={dialog} aria-labelledby="formula-title" onClose={onClose}>
    <header className="dialog-head"><h2 id="formula-title">فرمول {product.name}</h2>
      <button className="btn" type="button" data-close="" aria-label="بستن" onClick={close}>×</button>
    </header>
    <form className="dialog-body" onSubmit={submit}>
      <p className="production-facts">مبنای مصرف: ۱ {unit}</p>
      <ProductionTable headers={editorHeaders} rows={values.map(({ row, material, inputUnit, qty, units }, index) => ({
        key: row.key,
        cells: [
          <select key="material" aria-label="ماده اولیه" value={row.materialId} disabled={!canEdit || save.isPending} onChange={(event) => update(row.key, { materialId: event.target.value, inputUnit: "" })}>
            <option value="">انتخاب ماده</option>
            {materials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>,
          <input key="qty" className="num-in" data-nf="" inputMode="decimal" aria-label="مقدار مصرف" value={row.inputQty} readOnly={!canEdit || save.isPending} onChange={(event) => update(row.key, { inputQty: event.target.value })} />,
          <select key="unit" aria-label="واحد" value={inputUnit} disabled={!canEdit || save.isPending} onChange={(event) => update(row.key, { inputUnit: event.target.value })}>
            {units.map((option) => <option key={option}>{option}</option>)}
          </select>,
          material ? `${money(material.price)} / ${material.unit}` : "—",
          material && Number.isFinite(qty) ? money(material.price === undefined ? undefined : material.price * qty) : "—",
          canEdit ? <button key="remove" type="button" className="btn" data-remove="" aria-label="حذف ماده" disabled={save.isPending} onClick={() => setRows((previous) => previous.filter((_, rowIndex) => rowIndex !== index))}>×</button> : null,
        ],
      }))} />
      {canEdit && <button type="button" className="btn" data-add="" disabled={save.isPending} onClick={() => setRows((previous) => [...previous, emptyRow()])}>{"\uFF0B افزودن ماده"}</button>}
      <p data-formula-total="" aria-live="polite">هزینهٔ مواد هر {unit}: {money(total)}</p>
      <p className="error" role="alert">{error}</p>
      <div className="actions">
        {canEdit && <button className="btn primary" type="submit" disabled={save.isPending}>ذخیره فرمول</button>}
        <button className="btn" type="button" data-close="" onClick={close}>انصراف</button>
      </div>
    </form>
  </dialog>;
}

export function BomEditor({ canEdit, title = "فرمول تولید", initialProductId, includeInactive = true }: {
  canEdit: boolean;
  title?: string;
  initialProductId?: string;
  includeInactive?: boolean;
}) {
  const products = useAdminProductsQuery();
  const materials = useAdminMaterialsQuery();
  const [selected, setSelected] = useState<ProductAdminRow | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const formula = useBomQuery(selected?.id ?? null);
  const searchText = search ?? products.data?.items.find(({ id }) => id === initialProductId)?.code ?? "";
  const needle = normalize(searchText);
  const rows = (products.data?.items ?? [])
    .filter((product) => product.line === "prod" && (includeInactive || product.active) && [product.name, product.code].some((value) => normalize(value).includes(needle)))
    .sort(catalogOrder);

  return <div className="demo-products demo-formulation" data-section="formula">
    <div className="page-head"><div className="title-group"><h1>{title}</h1></div></div>
    <div className="production-tools">
      <input type="search" aria-label="نام یا کد محصول" placeholder="جست‌وجوی نام یا کد محصول" value={searchText} onChange={(event) => setSearch(event.target.value)} />
      <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={() => setSearch("")}>پاک کردن فیلترها</button>
    </div>
    <div id="production-queue" className="card"><div id="formula-results">
      {products.isPending || materials.isPending ? <p>در حال بارگذاری…</p>
        : products.isError || materials.isError ? <p className="error" role="alert">{products.error?.message ?? materials.error?.message}</p>
          : rows.length ? <ProductionTable headers={listHeaders} rows={rows.map((product) => ({
            key: product.id,
            cells: [product.name, `۱ ${product.unit || "مترمربع"}`, quantity.format(product.bom.length),
              product.bom.length ? money(product.bomCost) : "—",
              product.bom.length ? `نسخهٔ ${quantity.format(product.bomVersion ?? 1)}` : "فرمول تعریف نشده",
              <button key="action" className="btn" data-formula={product.id} type="button" onClick={() => setSelected(product)}>{canEdit ? (product.bom.length ? "ویرایش فرمول" : "تعریف فرمول") : "مشاهده فرمول"}</button>,
            ],
          }))} /> : <p>محصولی پیدا نشد.</p>}
      {selected && formula.isError && <p className="error" role="alert">{formula.error.message}</p>}
    </div></div>
    {selected && formula.data && createPortal(<FormulaDialog key={selected.id} product={selected} bom={formula.data} materials={[...(materials.data?.items ?? [])].sort(catalogOrder)} canEdit={canEdit} onClose={() => setSelected(null)} />, document.body)}
  </div>;
}
