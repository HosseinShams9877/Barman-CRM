"use client";

import { useState } from "react";
import {
  useCatalogMaterialsQuery,
  useCatalogProductsQuery,
} from "@modules/inventory/hooks/useCatalog";
import {
  formatToman,
  formatTomanInput,
  parseFaNumber,
  parseTomanInputToRial,
  toFaDigits,
} from "@core/formatting";
import { Button, DataTable, Dialog, Input, MoneyInput } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import { EmptyState } from "@components/shared";
import { ErrorState, LoadingState } from "@components/feedback";
import { useToast } from "@components/feedback";
import { ApiError } from "@core/errors";
import type { MaterialAdminRow } from "../services/catalog.service";
import {
  useAdminMaterialsQuery,
  useCreateMaterialMutation,
  useUpdateMaterialMutation,
} from "../hooks/useAdmin";
import { MATERIAL_UNITS } from "../constants/units";

type Props = {
  /** مجوز ویرایش (catalog.materials.edit). */
  canEdit: boolean;
};

type FormState = {
  code: string;
  name: string;
  unit: string;
  price: string;
  min: string;
};

function emptyForm(): FormState {
  return { code: "", name: "", unit: MATERIAL_UNITS[0], price: "", min: "۰" };
}

function toForm(m: MaterialAdminRow): FormState {
  return {
    code: m.code,
    name: m.name,
    unit: m.unit,
    price: formatTomanInput(m.price ?? 0),
    min: String(m.min),
  };
}

/**
 * کاتالوگ مواد اولیه — فهرست + ایجاد/ویرایش (PHASE_07 §۱۰).
 *
 * فیلدهای دیالوگ مطابق admin.js:58-65: کد و نام اجباری، قیمت می‌تواند
 * صفر باشد. قیمت/موجودی برای نقش‌های فاقد money.view فیلتر شده‌اند.
 */
export function MaterialCatalog({ canEdit }: Props) {
  const stock = useCatalogMaterialsQuery();
  const products = useCatalogProductsQuery();
  const query = useAdminMaterialsQuery();
  const createMutation = useCreateMaterialMutation();
  const updateMutation = useUpdateMaterialMutation();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialAdminRow | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState("");

  const openCreate = (): void => {
    setEditing(null);
    setForm(emptyForm());
    setErrors({});
    setOpen(true);
  };

  const openEdit = (m: MaterialAdminRow): void => {
    setEditing(m);
    setForm(toForm(m));
    setErrors({});
    setOpen(true);
  };

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      unit: form.unit as (typeof MATERIAL_UNITS)[number],
      price: parseTomanInputToRial(form.price),
      min: parseFaNumber(form.min),
    };

    if (!payload.code) setErrors((s) => ({ ...s, code: "کد ماده را وارد کنید." }));
    if (!payload.name) setErrors((s) => ({ ...s, name: "نام ماده را وارد کنید." }));
    if (!payload.code || !payload.name) return;

    const onOk = (): void => {
      toast.push(editing ? "ماده ذخیره شد." : "ماده اولیه ساخته شد.", "success");
      setOpen(false);
    };
    const onErr = (err: unknown): void => {
      const message = err instanceof ApiError ? err.message : "خطای غیرمنتظره.";
      if (message.includes("کد")) setErrors((st) => ({ ...st, code: message }));
      else toast.push(message, "danger");
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, data: payload }, { onSuccess: onOk, onError: onErr });
    } else {
      createMutation.mutate(payload, { onSuccess: onOk, onError: onErr });
    }
  };

  const dialog = (
    <Dialog
      open={open}
      title={editing ? "ویرایش ماده اولیه" : "ماده اولیه جدید"}
      onClose={() => setOpen(false)}
      footer={
        <>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            انصراف
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="material-form"
            isLoading={createMutation.isPending || updateMutation.isPending}
          >
            ذخیره
          </Button>
        </>
      }
    >
      <form id="material-form" className="grid2" onSubmit={submit} noValidate>
        <Input
          label="کد"
          name="mcode"
          value={form.code}
          onChange={(e) => setForm((s) => ({ ...s, code: e.target.value }))}
          error={errors["code"]}
          placeholder="RM-117"
          className="ltr"
          required
        />
        <Input
          label="نام"
          name="mname"
          value={form.name}
          onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
          error={errors["name"]}
          required
        />
        <div className="field">
          <label className="field-label" htmlFor="m-unit">
            واحد
          </label>
          <select
            id="m-unit"
            className="select"
            value={form.unit}
            onChange={(e) => setForm((s) => ({ ...s, unit: e.target.value }))}
          >
            {MATERIAL_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <MoneyInput
          label="قیمت خرید هر واحد (تومان)"
          name="mprice"
          value={form.price}
          onChange={(price) => setForm((s) => ({ ...s, price }))}
          hint="با هر خرید مواد، این قیمت خودکار به آخرین قیمت خرید به‌روزرسانی می‌شود"
        />
        <Input
          label="حداقل موجودی (هشدار)"
          name="mmin"
          inputMode="numeric"
          value={form.min}
          onChange={(e) => setForm((s) => ({ ...s, min: e.target.value }))}
        />
      </form>
    </Dialog>
  );

  if (query.isLoading) return <LoadingState label="در حال بارگذاری مواد…" />;
  if (query.isError) return <ErrorState message={query.error?.message ?? "خطا در بارگذاری."} />;

  const items = query.data?.items ?? [];
  if (items.length === 0) {
    return (
      <>
        <EmptyState
          title="ماده اولیه‌ای ثبت نشده"
          description={canEdit ? "اولین ماده اولیه را ایجاد کنید." : "هنوز ماده‌ای وجود ندارد."}
          action={
            canEdit ? (
              <Button variant="primary" onClick={openCreate}>
                ماده جدید
              </Button>
            ) : undefined
          }
        />
        {canEdit ? dialog : null}
      </>
    );
  }

  return (
    <div>
      <div className="admin-toolbar">
        <input className="input" type="search" aria-label="جست‌وجوی نام یا کد ماده اولیه" placeholder="جست‌وجوی نام یا کد ماده اولیه"
          value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="select" aria-label="موجودی" value={availability} onChange={(event) => setAvailability(event.target.value)}>
          <option value="">همه</option><option value="in">موجود</option><option value="out">ناموجود</option>
        </select>
        <Button variant="ghost" onClick={() => { setSearch(""); setAvailability(""); }}>پاک کردن فیلترها</Button>
        {canEdit ? (
          <Button
            variant="primary"
            leadingIcon={<Icon name="plus" size="icon-sm" />}
            onClick={openCreate}
          >
            ثبت ماده اولیه
          </Button>
        ) : null}
      </div>
      <DataTable<MaterialAdminRow>
        caption="فهرست مواد اولیه"
        rows={items.filter((row) => [row.code, row.name].some((value) => value.toLowerCase().includes(search.trim().toLowerCase())) &&
          (!availability || ((stock.data?.items.find((item) => item.id === row.id)?.onHand ?? 0) > 0) === (availability === "in")))}
        rowKey={(m) => m.id}
        columns={[
          { key: "code", header: "کد", render: (m) => <b className="ltr">{m.code}</b> },
          { key: "name", header: "ماده", render: (m) => <b>{m.name}</b> },
          { key: "unit", header: "واحد", render: (m) => m.unit },
          {
            key: "price",
            header: "آخرین قیمت خرید",
            render: (m) => (m.price !== undefined ? formatToman(m.price) : "—"),
          },
          { key: "min", header: "حداقل موجودی", render: (m) => m.min },
          {
            key: "stock",
            header: "موجودی",
            render: (m) => toFaDigits(stock.data?.items.find((s) => s.id === m.id)?.onHand ?? 0),
          },
          {
            key: "bomCount",
            header: "در فرمول چند محصول",
            render: (m) =>
              toFaDigits(
                products.data?.items.filter((p) => p.bom.some((b) => b.materialId === m.id))
                  .length ?? 0,
              ),
          },
          {
            key: "actions",
            header: "",
            render: (m) =>
              canEdit ? (
                <Button
                  variant="ghost"
                  size="sm"
                  leadingIcon={<Icon name="edit" size="icon-sm" />}
                  onClick={() => openEdit(m)}
                >
                  ویرایش
                </Button>
              ) : null,
          },
        ]}
      />
      {canEdit ? dialog : null}
    </div>
  );
}
