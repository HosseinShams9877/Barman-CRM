"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { Icon } from "@components/ui/Icon";
import { useCatalogMaterialsQuery } from "@modules/inventory/hooks/useCatalog";
import { useAdminMaterialsQuery, useCreateMaterialMutation, useUpdateMaterialMutation } from "../hooks/useAdmin";
import { MATERIAL_UNITS } from "../constants/units";
import type { MaterialAdminRow } from "../services/catalog.service";
import { CatalogTable, catalogMoney, normalizeCatalogSearch, type CatalogFilter } from "./ProductCatalog";

const headers = ["ماده اولیه", "کد", "واحد", "موجودی انبار", "حداقل موجودی", "قیمت خرید واحد (تومان)", "وضعیت موجودی"];
const searchLabel = "جست‌وجوی نام یا کد ماده اولیه";
const quantity = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });
const thresholdInput = new Intl.NumberFormat("fa-IR", { maximumSignificantDigits: 21 });

function stockStatus(stock: number, minimum: number) {
  if (stock < 0) return <span className="pill amber">کسری موجودی</span>;
  if (stock === 0) return <span className="pill amber">ناموجود</span>;
  if (stock < minimum) return <span className="pill amber">کمتر از حداقل</span>;
  return <span className="pill">موجود</span>;
}

function MaterialEditor({ material, onClose }: { material: MaterialAdminRow | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const create = useCreateMaterialMutation();
  const update = useUpdateMaterialMutation();
  const saving = create.isPending || update.isPending;
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const unit = material?.unit || "کیلو";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    const value = (id: string) => String(values.get(id) ?? "").trim();
    const code = toEnDigits(value("m-c")).toUpperCase();
    const name = value("m-n");
    if (!code || !name) return setError("کد و نام را وارد کنید");
    const priceInput = toEnDigits(value("m-p"));
    const minInput = toEnDigits(value("m-min"));
    if (![priceInput, minInput].every((number) => /^\d+(?:\.\d+)?$/.test(number))) {
      return setError("قیمت و حداقل موجودی معتبر وارد کنید");
    }
    const data = {
      code, name, unit: value("m-u"), price: Math.round(Number(priceInput) * 10),
      min: Number(minInput), rev: material?.rev,
    };
    setError("");
    try {
      if (material) await update.mutateAsync({ id: material.id, data });
      else await create.mutateAsync(data);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "ذخیره انجام نشد. فرم را دوباره باز کنید.");
    }
  }

  return <dialog className="admin-edit-dialog" data-catalog-editor="" ref={dialog} aria-labelledby="admin-edit-title" onClose={onClose}>
    <header className="dialog-head">
      <h2 id="admin-edit-title"><Icon name="flask" /> {material ? "ویرایش ماده اولیه" : "ماده اولیه جدید"}</h2>
      <button type="button" className="btn subtle" data-close="" aria-label="بستن" onClick={close}>×</button>
    </header>
    <form className="dialog-body" onSubmit={save}>
      <div className="admin-fields"><div className="grid2">
        <label className="field"><span>کد *</span><input className="input ltr" id="m-c" name="m-c" defaultValue={material?.code ?? ""} placeholder="RM-117" /></label>
        <label className="field"><span>نام *</span><input className="input" id="m-n" name="m-n" defaultValue={material?.name ?? ""} /></label>
        <label className="field"><span>واحد</span><select id="m-u" name="m-u" defaultValue={unit}>
          {[...new Set([...MATERIAL_UNITS, unit])].map((option) => <option key={option} value={option}>{option}</option>)}
        </select></label>
        <label className="field"><span>قیمت خرید هر واحد</span><input className="input num-in" id="m-p" name="m-p" data-nf="" inputMode="numeric" defaultValue={catalogMoney(material?.price ?? 0)} /></label>
        <label className="field"><span>حداقل موجودی (هشدار)</span><input className="input num-in" id="m-min" name="m-min" data-nf="" inputMode="decimal" defaultValue={thresholdInput.format(material?.min ?? 0)} /></label>
      </div></div>
      <p className="error" data-editor-error="" role="alert">{error}</p>
      <div className="admin-edit-actions">
        <button className="btn primary" type="submit" disabled={saving}>ذخیره</button>
        <button className="btn subtle" type="button" data-close="" onClick={close}>انصراف</button>
      </div>
    </form>
  </dialog>;
}

export function MaterialCatalog({ canEdit, title, embedded = false, controls, addLabel = "\uFF0B ثبت ماده اولیه" }: {
  canEdit: boolean;
  title?: string;
  embedded?: boolean;
  controls?: { filter: CatalogFilter; updateFilter: (values: Partial<CatalogFilter>) => void };
  addLabel?: string;
}) {
  const query = useAdminMaterialsQuery();
  const stock = useCatalogMaterialsQuery();
  const [editor, setEditor] = useState<{ item: MaterialAdminRow | null } | null>(null);
  const [localFilter, setLocalFilter] = useState({ query: "", stock: "" });
  const { query: search, stock: availability } = controls?.filter ?? localFilter;
  const updateFilter = (values: Partial<CatalogFilter>) => {
    if (controls) controls.updateFilter(values);
    else setLocalFilter((filter) => ({ ...filter, ...values }));
  };
  const balances = new Map((stock.data?.items ?? []).map(({ id, onHand }) => [id, onHand]));
  const needle = normalizeCatalogSearch(search);
  const visible = [...(query.data?.items ?? [])]
    .sort((first, second) => (first.createdAt ?? 0) - (second.createdAt ?? 0) || first.code.localeCompare(second.code))
    .filter(({ name, code }) => !needle || [name, code].some((text) => normalizeCatalogSearch(text).includes(needle)))
    .map((item) => ({ item, stock: balances.get(item.id) ?? 0 }))
    .filter(({ stock }) => !availability || (availability === "available" ? stock > 0 : stock <= 0));
  const content = <>
      <div className="product-filters">
        <input type="search" id="product-query" aria-label={searchLabel} placeholder={searchLabel} value={search} onChange={(event) => updateFilter({ query: event.target.value })} />
        <label hidden>دسته‌بندی<select id="product-category" /></label>
        <label>موجودی<select id="product-stock" value={availability} onChange={(event) => updateFilter({ stock: event.target.value })}>
          <option value="">همه</option><option value="available">موجود</option><option value="empty">ناموجود</option>
        </select></label>
        {canEdit && <button type="button" className="btn primary" data-admin-new="" onClick={() => setEditor({ item: null })}>{addLabel}</button>}
        <button type="button" className="btn subtle reset-toolbar" data-reset-toolbar="" onClick={() => updateFilter({ query: "", stock: "" })}>پاک کردن فیلترها</button>
      </div>
      <div id="product-results" aria-live="polite">
        {query.isPending || stock.isPending ? <p className="product-empty">در حال بارگذاری مواد…</p>
          : query.isError || stock.isError ? <div className="product-empty error">دریافت محصولات انجام نشد. <button className="btn subtle" data-retry="" type="button" onClick={() => { void query.refetch(); void stock.refetch(); }}>تلاش دوباره</button></div>
            : visible.length ? <CatalogTable headers={canEdit ? [...headers, "اقدام"] : headers} rows={visible.map(({ item, stock }) => ({
              key: item.id,
              cells: [
                item.name, <bdi key="code">{toFaDigits(item.code || "—")}</bdi>, item.unit || "—",
                <strong key="stock">{quantity.format(stock)}</strong>, quantity.format(item.min),
                <strong key="price">{item.price === undefined ? "قیمت ثبت نشده" : catalogMoney(item.price)}</strong>,
                stockStatus(stock, item.min),
                ...(canEdit ? [<button key="edit" className="btn subtle" data-admin-edit={item.id} onClick={() => setEditor({ item })}>ویرایش</button>] : []),
              ],
            }))} />
              : <p className="product-empty">ماده‌ای با این جست‌وجو یا فیلتر پیدا نشد.</p>}
      </div>
    {canEdit && editor && createPortal(<MaterialEditor material={editor.item} onClose={() => setEditor(null)} />, document.body)}
  </>;
  return embedded ? content : <div className="demo-products" data-section="products">
    {title && <div className="page-head"><div className="title-group"><h1>{title}</h1></div></div>}
    <section className="product-catalog">
      <div className="product-tabs" role="group" aria-label="خط محصول" />
      {content}
    </section>
  </div>;
}
