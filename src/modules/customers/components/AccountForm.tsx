"use client";

import { useState } from "react";
import type { z } from "zod";
import { Button, Dialog, Input } from "@components/ui";
import { formatPhoneFa } from "@core/formatting";
import { useCreateAccountMutation, useUpdateAccountMutation } from "../hooks/useAccounts";
import {
  createAccountSchema,
  updateAccountSchema,
} from "../schemas/account.schema";
import { useAccountTypeOptionsQuery } from "../hooks/useAccountTypes";
import {
  ContactEditor,
  emptyContact,
  type ContactDraft,
} from "./ContactEditor";
import { PhoneEditor, emptyPhone, type PhoneDraft } from "./PhoneEditor";
import type { AccountDetail } from "../types/account.types";

type CreateInput = z.infer<typeof createAccountSchema>;

export type AccountFormProps = {
  open: boolean;
  onClose: () => void;
  /** حساب موجود برای ویرایش — `null` یعنی ایجاد. */
  account: AccountDetail | null;
  /** پس از ایجاد موفق حساب (مثلاً انتخاب خودکار در فرم پیش‌فاکتور). */
  onCreated?: (account: AccountDetail) => void;
};

type FormState = {
  name: string;
  kind: string;
  active: boolean;
  address: string;
  /** شهر — app/admin.js:92 */
  city: string;
  /** ایمیل — app/admin.js:92 */
  email: string;
  /** کد / شناسه ملی — app/admin.js:92 */
  nid: string;
  note: string;
  phones: PhoneDraft[];
  contacts: ContactDraft[];
};

function toForm(account: AccountDetail | null): FormState {
  if (!account) {
    return {
      name: "",
      kind: "customer",
      active: true,
      address: "",
      city: "",
      email: "",
      nid: "",
      note: "",
      phones: [emptyPhone()],
      contacts: [],
    };
  }
  return {
    name: account.name,
    kind: account.kind,
    active: account.active,
    address: account.address,
    city: account.city,
    email: account.email,
    nid: account.nid,
    note: account.note,
    phones: account.phones.map((p) => ({
      key: p.id,
      kind: p.kind,
      number: formatPhoneFa(p.number),
    })),
    contacts: account.contacts.map((c) => ({
      key: c.id,
      name: c.name,
      role: c.role,
      phone: c.phone,
    })),
  };
}

/**
 * فرم ایجاد/ویرایش حساب با مدیریت تلفن‌ها و مخاطبین (PHASE_03 §۱۰).
 *
 * اعتبارسنجی با همان Zod سمت سرور (R-13) — قبل از ارسال، خطاهای هر فیلد
 * به کاربر نمایش داده می‌شوند. نرمال‌سازی تلفن در همین فرم نمایشی است.
 */
export function AccountForm({ open, onClose, account, onCreated }: AccountFormProps) {
  const isEdit = account !== null;
  const typesQuery = useAccountTypeOptionsQuery(open);
  const typeOptions = typesQuery.data?.items ?? [];
  const [form, setForm] = useState<FormState>(() => toForm(account));
  const selectedType = typeOptions.find((type) => type.key === form.kind);
  const requiresName = selectedType?.requiresName ?? false;
  const typesUnavailable = !typesQuery.isPending && typeOptions.length === 0;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [phoneErrors, setPhoneErrors] = useState<Record<string, string>>({});
  const [contactErrors, setContactErrors] = useState<Record<string, { name?: string; phone?: string }>>({});

  const createMutation = useCreateAccountMutation();
  const updateMutation = useUpdateAccountMutation();
  const mutation = isEdit ? updateMutation : createMutation;

  const buildPayload = (): CreateInput => ({
    name: form.name.trim(),
    kind: form.kind,
    active: form.active,
    address: form.address.trim(),
    city: form.city.trim(),
    email: form.email.trim(),
    nid: form.nid.trim(),
    note: form.note.trim(),
    phones: form.phones
      .filter((p) => p.number.trim().length > 0)
      .map((p) => ({ kind: p.kind, number: p.number.trim() })),
    contacts: form.contacts
      .filter((c) => c.name.trim().length > 0)
      .map((c) => ({
        name: c.name.trim(),
        role: c.role.trim(),
        phone: c.phone.trim(),
      })),
  });

  /** اجرای Zod سمت کلاینت و تبدیل pathها به خطای فیلد. */
  const validate = (): boolean => {
    const payload = buildPayload();
    const schema = isEdit ? updateAccountSchema : createAccountSchema;
    const parsed = schema.safeParse(payload);
    if (parsed.success) {
      setFieldErrors({});
      setPhoneErrors({});
      setContactErrors({});
      return true;
    }
    const fields: Record<string, string> = {};
    const phones: Record<string, string> = {};
    const contacts: Record<string, { name?: string; phone?: string }> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      if (path.startsWith("phones.") && form.phones.length > 0) {
        const idx = issue.path[1];
        const draft = form.phones[Number(idx)];
        if (draft) phones[draft.key] = issue.message;
      } else if (path.startsWith("contacts.")) {
        const idx = issue.path[1];
        const draft = form.contacts[Number(idx)];
        if (draft) {
          const field = String(issue.path[2] ?? "");
          contacts[draft.key] = {
            ...(contacts[draft.key] ?? {}),
            ...(field === "name" ? { name: issue.message } : {}),
            ...(field === "phone" ? { phone: issue.message } : {}),
          };
        }
      } else {
        fields[path] = issue.message;
      }
    }
    setFieldErrors(fields);
    setPhoneErrors(phones);
    setContactErrors(contacts);
    return false;
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!selectedType) {
      setFieldErrors({ kind: "نوع حساب را انتخاب کنید." });
      return;
    }
    // نام فقط برای انواعی اجباری است که requiresName دارند (فاز ۱۰).
    if (requiresName && form.name.trim().length === 0) {
      setFieldErrors({ name: "نام حساب برای این نوع اجباری است." });
      return;
    }
    if (!validate()) return;

    const payload = buildPayload();
    if (isEdit && account) {
      updateMutation.mutate({ id: account.id, data: payload }, { onSuccess: () => onClose() });
    } else {
      createMutation.mutate(payload, {
        onSuccess: (created) => {
          onCreated?.(created);
          onClose();
        },
      });
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? `ویرایش حساب ${account?.id}` : "ایجاد حساب مشتری"}
      description="تلفن‌ها و مخاطبین را می‌توانید به‌صورت چندگانه اضافه کنید."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button
            type="submit"
            form="account-form"
            isLoading={mutation.isPending}
            disabled={typeOptions.length === 0}
          >
            {isEdit ? "ذخیره تغییرات" : "ایجاد حساب"}
          </Button>
        </>
      }
    >
      <form id="account-form" className="stack gap-4" onSubmit={handleSubmit} noValidate>
        {mutation.error ? (
          <p className="field-error" role="alert">
            {mutation.error.message}
          </p>
        ) : null}

        <div className="repeat-row">
          <Input
            id="account-name"
            name="name"
            label="نام حساب"
            required={requiresName}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            error={fieldErrors.name}
            disabled={mutation.isPending}
            placeholder={selectedType && !requiresName ? "اختیاری" : "مثلاً شرکت نمونه"}
          />
          <div className="field">
            <label className="field-label" htmlFor="account-kind">
              نوع حساب
            </label>
            <select
              id="account-kind"
              name="kind"
              className="select"
              required
              value={selectedType?.key ?? ""}
              onChange={(e) => {
                setForm((f) => ({ ...f, kind: e.target.value }));
                setFieldErrors((errors) => ({ ...errors, kind: "" }));
              }}
              disabled={mutation.isPending}
              aria-invalid={fieldErrors.kind ? true : undefined}
              aria-describedby={fieldErrors.kind || typesUnavailable ? "account-kind-error" : undefined}
            >
              <option value="" disabled>
                {typesQuery.isPending
                  ? "در حال بارگذاری انواع حساب…"
                  : typesUnavailable
                    ? "انواع حساب در دسترس نیست"
                    : "نوع حساب را انتخاب کنید"}
              </option>
              {typeOptions.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            {typesUnavailable ? (
              <div className="stack gap-1">
                <p id="account-kind-error" className="field-error" role="alert">
                  {typesQuery.error?.message ?? "فهرست انواع حساب خالی است."}
                </p>
                <Button type="button" variant="ghost" isLoading={typesQuery.isFetching} onClick={() => void typesQuery.refetch()}>
                  تلاش مجدد
                </Button>
              </div>
            ) : fieldErrors.kind ? (
              <p id="account-kind-error" className="field-error" role="alert">{fieldErrors.kind}</p>
            ) : null}
          </div>
        </div>

        <div className="repeat-row">
          <Input
            id="account-city"
            name="city"
            label="شهر"
            value={form.city}
            onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            disabled={mutation.isPending}
            placeholder="مثلاً تهران"
          />
          <Input
            id="account-email"
            name="email"
            label="ایمیل"
            type="email"
            dir="ltr"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            disabled={mutation.isPending}
            placeholder="info@example.com"
          />
          <Input
            id="account-nid"
            name="nid"
            label="کد / شناسه ملی"
            dir="ltr"
            value={form.nid}
            onChange={(e) => setForm((f) => ({ ...f, nid: e.target.value }))}
            disabled={mutation.isPending}
          />
        </div>

        <div className="repeat-row">
          <Input
            id="account-address"
            name="address"
            label="نشانی"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            disabled={mutation.isPending}
          />
          <div className="field">
            <label className="field-label" htmlFor="account-active">
              وضعیت حساب
            </label>
            <select
              id="account-active"
              className="select"
              value={form.active ? "1" : "0"}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.value === "1" }))}
              disabled={mutation.isPending}
            >
              <option value="1">فعال</option>
              <option value="0">غیرفعال</option>
            </select>
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="account-note">
            یادداشت
          </label>
          <textarea
            id="account-note"
            className="textarea"
            rows={3}
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            disabled={mutation.isPending}
          />
        </div>

        <fieldset className="stack gap-2" disabled={mutation.isPending}>
          <legend className="field-label">تلفن‌ها</legend>
          <PhoneEditor
            phones={form.phones}
            onChange={(phones) => setForm((f) => ({ ...f, phones }))}
            errors={phoneErrors}
            disabled={mutation.isPending}
          />
        </fieldset>

        <fieldset className="stack gap-2" disabled={mutation.isPending}>
          <legend className="field-label">مخاطبین</legend>
          <ContactEditor
            contacts={form.contacts}
            onChange={(contacts) => setForm((f) => ({ ...f, contacts }))}
            errors={contactErrors}
            disabled={mutation.isPending}
          />
        </fieldset>
      </form>
    </Dialog>
  );
}
