"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { formatPhoneFa, normalizePhone, toEnDigits } from "@core/formatting";
import type { SupplierAdminRow, SupplierCatalog, SupplierKind } from "../services/supplier.service";
import { useAdminSuppliersQuery, useCreateSupplierMutation, useUpdateSupplierMutation } from "../hooks/useAdmin";
import { catalogMoney } from "./ProductCatalog";

const columns = ["نام", "کد", "نوع", "تلفن", "شرایط پرداخت", "اقلام قابل تأمین", "مانده بدهی (تومان)", "اقدام"];
const normalize = (value: string) => toEnDigits(value).toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, "");

function SupplierEditor({ item, options, onClose }: {
  item: SupplierAdminRow | null;
  options: SupplierCatalog["options"];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<SupplierKind>(item?.kind ?? "raw");
  const [error, setError] = useState("");
  const create = useCreateSupplierMutation();
  const update = useUpdateSupplierMutation();
  const saving = create.isPending || update.isPending;
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const text = (key: string) => String(fields.get(key) ?? "").trim();
    const name = text("s-n");
    const phone = normalizePhone(text("s-p"));
    const email = text("s-e");
    if (!name) return setError("نام را وارد کنید.");
    if (phone && !/^0\d{10}$/.test(phone)) return setError("تلفن معتبر وارد کنید.");
    if (email && !form.querySelector<HTMLInputElement>("#s-e")?.validity.valid) return setError("ایمیل معتبر وارد کنید.");
    const data = {
      kind, name, phone, email, terms: text("s-t"), bank: text("s-b"), address: text("s-a"),
      items: fields.getAll("s-items").map(String), rev: item?.rev,
    };
    setError("");
    try {
      if (item) await update.mutateAsync({ id: item.id, data });
      else await create.mutateAsync(data);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "ذخیره انجام نشد. فرم را دوباره باز کنید.");
    }
  }

  return <dialog className="admin-edit-dialog" data-catalog-editor="" ref={dialog} aria-labelledby="admin-edit-title" onClose={onClose}>
    <header className="dialog-head"><h2 id="admin-edit-title">{item ? "ویرایش تأمین‌کننده" : "تأمین‌کننده جدید"}</h2>
      <button type="button" className="btn subtle" data-close="" aria-label="بستن" onClick={close}>×</button>
    </header>
    <form className="dialog-body" noValidate onSubmit={submit}>
      <div className="admin-fields">
        <div className="grid2">
          <label className="field"><span>نام</span><input className="input" id="s-n" name="s-n" defaultValue={item?.name ?? ""} /></label>
          <label className="field"><span>نوع</span><select id="s-k" name="s-k" value={kind} onChange={(event) => setKind(event.target.value as SupplierKind)}>
            <option value="raw">تأمین‌کننده مواد اولیه</option><option value="agency">نمایندگی</option>
          </select></label>
          <label className="field"><span>تلفن</span><input className="input" type="tel" id="s-p" name="s-p" defaultValue={item?.phone ?? ""} /></label>
          <label className="field"><span>شرایط معمول پرداخت</span><input className="input" id="s-t" name="s-t" defaultValue={item?.terms ?? ""} /></label>
          <label className="field"><span>حساب / شبا</span><input className="input" id="s-b" name="s-b" defaultValue={item?.bank ?? ""} /></label>
          <label className="field"><span>ایمیل</span><input className="input" type="email" id="s-e" name="s-e" defaultValue={item?.email ?? ""} /></label>
          <label className="field"><span>نشانی</span><input className="input" id="s-a" name="s-a" defaultValue={item?.address ?? ""} /></label>
          <label className="field"><span>کالاهای قابل تأمین (چندانتخابی)</span><select id="s-items" name="s-items" multiple key={kind} defaultValue={item?.kind === kind ? item.items : []}>
            {options[kind].map(({ id, name, code }) => <option key={id} value={id}>{name} · {code}</option>)}
          </select></label>
        </div>
        <p className="red-t" data-error="" role="alert">{error}</p>
      </div>
      <p className="error" data-editor-error="" role="alert" />
      <div className="admin-edit-actions">
        <button className="btn primary" type="submit" disabled={saving}>ذخیره</button>
        <button className="btn subtle" type="button" data-close="" onClick={close}>انصراف</button>
      </div>
    </form>
  </dialog>;
}

export function SuppliersPanel({ canEdit, title }: { canEdit: boolean; title: string }) {
  const query = useAdminSuppliersQuery();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [editor, setEditor] = useState<{ item: SupplierAdminRow | null } | null>(null);
  const options = query.data?.options ?? { raw: [], agency: [] };
  const names = new Map([...options.raw, ...options.agency].map(({ id, name }) => [id, name]));
  const needle = normalize(search);
  const visible = (query.data?.items ?? []).filter((item) => (!kind || item.kind === kind) &&
    [item.name, item.phone, item.invoiceNumber ?? item.id].some((value) => normalize(value).includes(needle)));

  return <div className="demo-products admin-suppliers" data-section="suppliers">
    <div className="page-head"><div className="title-group"><h1>{title}</h1></div>
      {canEdit && <button className="btn primary" type="button" data-admin-supplier="" onClick={() => setEditor({ item: null })}>{"\uFF0B ثبت تأمین‌کننده"}</button>}
    </div>
    <div className="product-filters">
      <input type="search" aria-label="نام یا تلفن تأمین‌کننده" placeholder="جست‌وجوی نام یا تلفن" value={search} onChange={(event) => setSearch(event.target.value)} />
      <label>نوع<select aria-label="نوع تأمین‌کننده" value={kind} onChange={(event) => setKind(event.target.value)}>
        <option value="">همه</option><option value="raw">تأمین‌کننده مواد اولیه</option><option value="agency">نمایندگی</option>
      </select></label>
      <button className="btn subtle reset-toolbar" data-reset-toolbar="" type="button" onClick={() => { setSearch(""); setKind(""); }}>پاک کردن فیلترها</button>
    </div>
    <section className="card" id="admin-supplier-results" aria-live="polite">
      {query.isPending ? <p className="product-empty">در حال بارگذاری تأمین‌کنندگان…</p>
        : query.isError ? <p className="product-empty error" role="alert">{query.error.message}</p>
          : visible.length ? <table className="data-table buy-table">
            <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{visible.map((item) => {
              const cells = [
                <strong key="name">{item.name}</strong>, <bdi key="code">{item.invoiceNumber ?? item.id}</bdi>,
                <span className="pill" key="kind">{item.kind === "agency" ? "نمایندگی" : "مواد اولیه"}</span>,
                <bdi key="phone">{formatPhoneFa(item.phone) || "—"}</bdi>, item.terms || "—",
                item.items.map((id) => names.get(id)).filter(Boolean).join("، ") || "—",
                item.balance === undefined ? "—" : catalogMoney(item.balance),
                canEdit ? <button key="edit" type="button" className="btn subtle" data-admin-supplier={item.id} onClick={() => setEditor({ item })}>ویرایش</button> : null,
              ];
              return <tr key={item.id}>{cells.map((cell, index) => <td key={columns[index]} data-label={columns[index]}><div>{cell}</div></td>)}</tr>;
            })}</tbody>
          </table> : <p className="product-empty">تأمین‌کننده‌ای با این جست‌وجو پیدا نشد.</p>}
    </section>
    {canEdit && editor && createPortal(<SupplierEditor item={editor.item} options={options} onClose={() => setEditor(null)} />, document.body)}
  </div>;
}
