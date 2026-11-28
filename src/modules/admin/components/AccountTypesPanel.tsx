"use client";

/**
 * AccountTypesPanel — مدیریت انواع حساب (فاز ۱۰).
 *
 * ادمین می‌تواند نوع جدید بسازد، برچسب/نیاز به نام را ویرایش کند و نوع
 * بدون استفاده را حذف کند. نوع سیستمی «ناشناخته» و نوع در حال استفاده
 * قابل حذف نیستند (سرویس ۴۰۹ می‌دهد).
 */
import { useState } from "react";
import { Button, Card, DataTable, Dialog, Input } from "@components/ui";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { ApiError } from "@core/errors";
import { toFaDigits } from "@core/formatting";
import {
  useAccountTypesAdminQuery,
  useCreateAccountTypeMutation,
  useDeleteAccountTypeMutation,
  useUpdateAccountTypeMutation,
  type AccountTypeAdminRow,
} from "../hooks/useAdmin";

type Props = { canEdit: boolean };

export function AccountTypesPanel({ canEdit }: Props) {
  const query = useAccountTypesAdminQuery();
  const create = useCreateAccountTypeMutation();
  const update = useUpdateAccountTypeMutation();
  const remove = useDeleteAccountTypeMutation();
  const toast = useToast();

  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [requiresName, setRequiresName] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AccountTypeAdminRow | null>(null);

  const fail = (err: unknown): void =>
    toast.push(err instanceof ApiError ? err.message : "خطای غیرمنتظره.", "danger");

  const handleCreate = (e: React.FormEvent): void => {
    e.preventDefault();
    setFormError(null);
    if (label.trim().length === 0) {
      setFormError("برچسب نوع را وارد کنید.");
      return;
    }
    create.mutate(
      { label: label.trim(), requiresName, ...(key.trim() ? { key: key.trim() } : {}) },
      {
        onSuccess: (row) => {
          setLabel("");
          setKey("");
          setRequiresName(true);
          toast.push(`نوع «${row.label}» اضافه شد.`, "success");
        },
        onError: (err) => {
          setFormError(err.message);
        },
      },
    );
  };

  const handleDelete = (row: AccountTypeAdminRow): void => {
    remove.mutate(row.key, {
      onSuccess: () => toast.push(`نوع «${row.label}» حذف شد.`, "success"),
      onError: fail,
    });
  };

  if (query.isLoading) return <LoadingState label="در حال بارگذاری انواع حساب…" />;
  if (query.isError && !query.data) {
    return (
      <ErrorState
        message={query.error.message}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="hint">
        انواع حساب در فرم مشتری، فیلترها و گزارش‌ها استفاده می‌شوند. نوع «ناشناخته» سیستمی
        است (برای سرنخ‌های بدون حساب) و حذف نمی‌شود.
      </p>

      {canEdit ? (
        <Card title="نوع جدید">
          <form className="flex flex-wrap items-end gap-3" onSubmit={handleCreate}>
            <Input
              id="at-label"
              label="برچسب"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="مثلاً مشتری خانگی"
              disabled={create.isPending}
            />
            <Input
              id="at-key"
              label="کلید (اختیاری)"
              dir="ltr"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="home-customer"
              disabled={create.isPending}
            />
            <div className="field">
              <label className="field-label" htmlFor="at-requires">
                نیاز به نام
              </label>
              <select
                id="at-requires"
                className="select"
                value={requiresName ? "1" : "0"}
                onChange={(e) => setRequiresName(e.target.value === "1")}
                disabled={create.isPending}
              >
                <option value="1">بله</option>
                <option value="0">خیر</option>
              </select>
            </div>
            <Button type="submit" isLoading={create.isPending}>
              افزودن نوع
            </Button>
            {formError ? (
              <p className="field-error" role="alert">
                {formError}
              </p>
            ) : null}
          </form>
        </Card>
      ) : null}

      <DataTable
        caption="انواع حساب"
        rowKey={(row) => row.key}
        rows={query.data?.items ?? []}
        columns={[
          { key: "label", header: "برچسب", render: (row) => <b>{row.label}</b> },
          { key: "key", header: "کلید", render: (row) => <span dir="ltr">{row.key}</span> },
          {
            key: "requiresName",
            header: "نیاز به نام",
            render: (row) => (row.requiresName ? "بله" : "خیر"),
          },
          { key: "usage", header: "تعداد حساب", render: (row) => toFaDigits(row.usageCount) },
          {
            key: "actions",
            header: "عملیات",
            render: (row) =>
              canEdit ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
                    ویرایش
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(row)}
                    disabled={row.system || row.usageCount > 0 || remove.isPending}
                    title={
                      row.system
                        ? "نوع سیستمی قابل حذف نیست"
                        : row.usageCount > 0
                          ? "این نوع در حال استفاده است"
                          : "حذف"
                    }
                  >
                    حذف
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />

      {editing ? (
        <AccountTypeEditDialog
          row={editing}
          onClose={() => setEditing(null)}
          onSave={(data) =>
            update.mutate(
              { key: editing.key, data },
              {
                onSuccess: () => {
                  toast.push("نوع حساب ذخیره شد.", "success");
                  setEditing(null);
                },
                onError: fail,
              },
            )
          }
          saving={update.isPending}
        />
      ) : null}
    </div>
  );
}

function AccountTypeEditDialog({
  row,
  onClose,
  onSave,
  saving,
}: {
  row: AccountTypeAdminRow;
  onClose: () => void;
  onSave: (data: { label: string; requiresName: boolean; sort: number }) => void;
  saving: boolean;
}) {
  const [label, setLabel] = useState(row.label);
  const [requiresName, setRequiresName] = useState(row.requiresName);
  const [sort, setSort] = useState(String(row.sort));

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={`ویرایش نوع «${row.label}»`}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button
            type="button"
            isLoading={saving}
            onClick={() =>
              onSave({ label: label.trim(), requiresName, sort: Number(sort) || row.sort })
            }
          >
            ذخیره
          </Button>
        </>
      }
    >
      <div className="stack gap-3">
        <Input id="at-edit-label" label="برچسب" value={label} onChange={(e) => setLabel(e.target.value)} />
        <div className="field">
          <label className="field-label" htmlFor="at-edit-requires">
            نیاز به نام
          </label>
          <select
            id="at-edit-requires"
            className="select"
            value={requiresName ? "1" : "0"}
            onChange={(e) => setRequiresName(e.target.value === "1")}
            disabled={row.system}
          >
            <option value="1">بله</option>
            <option value="0">خیر</option>
          </select>
          {row.system ? <p className="field-hint">نوع سیستمی همیشه بدون نام است.</p> : null}
        </div>
        <Input
          id="at-edit-sort"
          label="ترتیب نمایش"
          dir="ltr"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        />
        <p className="field-hint">
          کلید نوع (<span dir="ltr">{row.key}</span>) پایدار است و تغییر نمی‌کند.
        </p>
      </div>
    </Dialog>
  );
}
