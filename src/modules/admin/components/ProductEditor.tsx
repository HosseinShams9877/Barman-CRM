"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { useCreateProductMutation, useUpdateProductMutation } from "../hooks/useAdmin";
import type { ProductAdminRow, ProductCatalogResult } from "../services/catalog.service";
import type { CatalogLine } from "./ProductCatalog";

const units = ["مترمربع", "مترطول", "عدد", "شاخه", "بسته", "کیلو"];
const money = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });

function Field({ label, children, line, hidden }: {
  label: string;
  children: ReactNode;
  line?: CatalogLine;
  hidden?: boolean;
}) {
  return <label className="field" data-product-field={line} hidden={hidden}><span>{label}</span>{children}</label>;
}

export function ProductEditor({ line, product, catalog, onClose }: {
  line: CatalogLine;
  product: ProductAdminRow | null;
  catalog: ProductCatalogResult;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState(product?.line === "agency" ? "agency" : product ? "prod" : line);
  const [error, setError] = useState("");
  const create = useCreateProductMutation();
  const update = useUpdateProductMutation();
  const saving = create.isPending || update.isPending;
  const categories = [...new Set(catalog.items.map(({ category }) => category))];
  const unit = product?.unit || units[0];
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    const read = (id: string) => String(values.get(id) ?? "").trim();
    const code = toEnDigits(read("p-c")).toUpperCase();
    const name = read("p-n");
    const priceInput = toEnDigits(read("p-pr")).replace(/[٬,]/g, "").replace("٫", ".");
    const price = /^\d+(?:\.\d+)?$/.test(priceInput) ? Math.round(Number(priceInput) * 10) : NaN;
    if (!code || !name || !(price > 0)) return setError("کد، نام و قیمت را وارد کنید");
    if (catalog.items.some((item) => item.code === code && item.id !== product?.id)) return setError("این کد برای محصول دیگری است");
    const supplierId = read("p-s") || null;
    if (type === "agency" && !supplierId && (product?.line !== type || product.supplierId)) {
      return setError("نمایندگی تأمین‌کننده را انتخاب کنید");
    }
    const daysInput = toEnDigits(read("p-d")).replace(/[٬,]/g, "");
    const days = daysInput ? Number(daysInput) : NaN;
    if (type === "prod" && (!Number.isSafeInteger(days) || days < 0)) {
      return setError("زمان تولید را به‌صورت تعداد روز کامل وارد کنید.");
    }
    const customFields = Object.fromEntries(catalog.fields.filter((field) => field.line === "all" || field.line === type).map((field) => {
      const value = read("p-custom-" + field.id);
      return [field.id, field.kind === "number" ? toEnDigits(value) : value];
    }));
    setError("");
    const data = {
      code, name, line: type, supplierId, unit: read("p-u"), days: type === "prod" ? days : product?.days ?? 2,
      price, category: read("p-cat"), colors: read("p-co"), active: read("p-a") === "1",
      brand: read("p-brand"), specs: read("p-specs"), customFields, rev: product?.rev,
    };
    try {
      if (product) await update.mutateAsync({ id: product.id, data });
      else await create.mutateAsync(data);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "ذخیره انجام نشد. فرم را دوباره باز کنید.");
    }
  }

  return <dialog className="admin-edit-dialog" data-catalog-editor="" ref={dialog} aria-labelledby="admin-edit-title" onClose={onClose}>
    <header className="dialog-head">
      <h2 id="admin-edit-title"><svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
        <path d="m12 3 9 4.5v9L12 21l-9-4.5v-9z" /><path d="m3 7.5 9 4.5 9-4.5M12 12v9" />
      </svg> {product ? "ویرایش محصول" : "محصول جدید"}</h2>
      <button type="button" className="btn subtle" data-close="" aria-label="بستن" onClick={close}>×</button>
    </header>
    <form className="dialog-body" onSubmit={save}>
      <div className="admin-fields"><div className="grid2">
        <Field label="کد محصول *"><input className="input ltr" id="p-c" name="p-c" defaultValue={product?.code ?? ""} placeholder="BR-139" /></Field>
        <Field label="نام *"><input className="input" id="p-n" name="p-n" defaultValue={product?.name ?? ""} /></Field>
        <Field label="نوع"><select id="p-l" name="p-l" value={type} onChange={(event) => setType(event.target.value === "agency" ? "agency" : "prod")}>
          <option value="prod">تولید خودمان</option><option value="agency">نمایندگی</option>
        </select></Field>
        <Field label="دسته"><input className="input" id="p-cat" name="p-cat" list="p-cats" defaultValue={product?.category ?? ""} />
          <datalist id="p-cats">{categories.map((category) => <option key={category} value={category} />)}</datalist>
        </Field>
        <Field label="واحد فروش"><select id="p-u" name="p-u" defaultValue={unit}>
          {[...new Set([...units, unit])].map((option) => <option key={option} value={option}>{option}</option>)}
        </select></Field>
        <Field label="قیمت فروش هر واحد (تومان) *"><input className="input num-in" id="p-pr" name="p-pr" data-nf="" inputMode="numeric" defaultValue={money.format(Math.round((product?.price ?? 0) / 10))} /></Field>
        <Field label="رنگ‌ها (با ویرگول جدا کنید)"><input className="input" id="p-co" name="p-co" defaultValue={product?.colors.join("، ") ?? ""} /></Field>
        <Field label="زمان تولید (روز)" line="prod" hidden={type !== "prod"}><input className="input num-in" id="p-d" name="p-d" data-nf="" inputMode="numeric" defaultValue={toFaDigits(product?.days ?? 2)} /></Field>
        <Field label="نمایندگی تأمین‌کننده" line="agency" hidden={type !== "agency"}>
          <select id="p-s" name="p-s" defaultValue={product?.supplierId ?? ""}>
            <option value="">انتخاب نمایندگی</option>
            {catalog.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
          </select>
        </Field>
        <Field label="وضعیت"><select id="p-a" name="p-a" defaultValue={product?.active === false ? "0" : "1"}>
          <option value="1">فعال (در پیش‌فاکتور می‌آید)</option><option value="0">غیرفعال</option>
        </select></Field>
        <Field label="برند"><input className="input" id="p-brand" name="p-brand" type="text" defaultValue={product?.brand ?? ""} /></Field>
        <Field label="مشخصات"><input className="input" id="p-specs" name="p-specs" type="text" defaultValue={product?.specs ?? ""} /></Field>
        {catalog.fields.map((field) => {
          const id = "p-custom-" + field.id;
          const value = product?.customFields?.[field.id] ?? "";
          return <div key={field.id} data-product-field={field.line} hidden={field.line !== "all" && field.line !== type}>
            <Field label={field.title}>{field.kind === "choice"
              ? <select id={id} name={id} defaultValue={value}>
                {["", ...new Set([...field.choices, value].filter(Boolean))].map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              : <input className="input" id={id} name={id} defaultValue={value}
                type={field.kind === "text" ? "text" : undefined} inputMode={field.kind === "number" ? "decimal" : undefined} />}
            </Field>
          </div>;
        })}
      </div></div>
      <p className="error" data-editor-error="" role="alert">{error}</p>
      <div className="admin-edit-actions">
        <button className="btn primary" type="submit" disabled={saving}>ذخیره</button>
        <button className="btn subtle" type="button" data-close="" onClick={close}>انصراف</button>
      </div>
    </form>
  </dialog>;
}
