"use client";

import { useMemo, useState } from "react";
import { Icon } from "@components/ui/Icon";
import { ErrorState, LoadingState } from "@components/feedback";
import { useToast } from "@components/feedback";
import { ApiError } from "@core/errors";
import { parseFaNumber, toFaDigits } from "@core/formatting";
import { ROLE_LABELS, type Role } from "@core/permissions";
import { useSettingsQuery, useSaveSettingsMutation } from "../hooks/useAdmin";

type Props = {
  /** مجوز ویرایش (admin.settings) — فقط admin/management (FULL). */
  canEdit: boolean;
};

/**
 * فیلدهای ویرایش‌شده — مقادیر غایب از سمت سرور خوانده می‌شوند
 * (بدون effect همگان‌سازی — react-hooks lint).
 */
type Edits = {
  company?: Partial<{ name: string; en: string; tagline: string; phone: string; address: string; bale: string }>;
  vat?: string;
  validDays?: string;
  caps?: Partial<Record<Role, string>>;
};

/** نقش‌های فرم سقف تخفیف — admin.js:145 (فقط این سه نقش). */
const CAP_ROLES: readonly Role[] = ["sales", "salesManager", "management"];
const companyFields = [
  ["name", "st-n", "نام شرکت", false],
  ["en", "st-en", "نام انگلیسی", true],
  ["tagline", "st-t", "شعار / توضیح", false],
  ["phone", "st-p", "تلفن", false],
  ["address", "st-a", "آدرس", false],
  ["bale", "st-b", "کانال بله / سایت", true],
] as const;

function toDisplay(v: number | undefined | null): string {
  return v === undefined || v === null ? "" : toFaDigits(String(v));
}

/**
 * تنظیمات شرکت — PHASE_07 §۱۰ / دروازه خروج ۴.
 *
 * فیلدهای فرم مطابق admin.js:141-146: اطلاعات شرکت، مالیات، اعتبار
 * پیش‌فاکتور و سقف تخفیف سه نقش. ذخیره در یک ردیف singleton.
 */
export function SettingsPanel({ canEdit }: Props) {
  const query = useSettingsQuery();
  const saveMutation = useSaveSettingsMutation();
  const toast = useToast();
  const [edits, setEdits] = useState<Edits>({});
  const [vatError, setVatError] = useState<string | null>(null);

  const s = query.data;
  const company = useMemo(() => ({ ...(s?.company ?? {}), ...edits.company }), [s, edits.company]);

  const setCompany = (key: keyof NonNullable<Edits["company"]>, value: string): void => {
    setEdits((e) => ({ ...e, company: { ...e.company, [key]: value } }));
  };
  const setCap = (role: Role, value: string): void => {
    setEdits((e) => ({ ...e, caps: { ...e.caps, [role]: value } }));
  };

  const vat = edits.vat ?? toDisplay(s?.vat);
  const validDays = edits.validDays ?? toDisplay(s?.validDays);

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!s || !canEdit || saveMutation.isPending) return;

    const vatNum = parseFaNumber(vat);
    if (!(vatNum >= 0 && vatNum <= 100)) {
      setVatError("مالیات بین ۰ و ۱۰۰ درصد است.");
      return;
    }
    setVatError(null);

    const caps: Partial<Record<Role, number>> = {};
    for (const r of CAP_ROLES) {
      const edited = edits.caps?.[r];
      if (edited !== undefined) {
        caps[r] = parseFaNumber(edited);
      } else if (s.discountCap?.[r] !== undefined && s.discountCap[r] !== null) {
        caps[r] = s.discountCap[r] as number;
      }
    }

    saveMutation.mutate(
      {
        vat: vatNum,
        validDays: parseFaNumber(validDays),
        company: {
          name: company.name ?? "",
          en: company.en ?? "",
          tagline: company.tagline ?? "",
          phone: company.phone ?? "",
          address: company.address ?? "",
          bale: company.bale ?? "",
        },
        discountCap: caps,
      },
      {
        onSuccess: () => {
          setEdits({});
          toast.push("تنظیمات ذخیره شد.", "success");
        },
        onError: (err) => toast.push(err instanceof ApiError ? err.message : "خطای غیرمنتظره.", "danger"),
      },
    );
  };

  if (query.isLoading) return <LoadingState label="در حال بارگذاری تنظیمات…" />;
  if (query.isError) return <ErrorState message={query.error?.message ?? "خطا در بارگذاری."} />;
  if (!s) return null;

  return (
    <form className="admin-general-settings" onSubmit={submit} noValidate>
      <div className="grid3">
        {companyFields.map(([key, id, label, ltr]) => (
          <label className="field" key={key}><span>{label}</span>
            <input className={ltr ? "input ltr" : "input"} id={id} value={company[key] ?? ""}
              disabled={!canEdit} onChange={(event) => setCompany(key, event.target.value)} />
          </label>
        ))}
        <label className="field"><span>مالیات بر ارزش افزوده (٪)</span>
          <input className="input" id="st-v" inputMode="numeric" value={vat} disabled={!canEdit}
            aria-invalid={vatError ? true : undefined} aria-describedby={vatError ? "st-v-error" : undefined}
            onChange={(event) => setEdits((prior) => ({ ...prior, vat: event.target.value }))} />
          {vatError && <small className="field-error" id="st-v-error" role="alert">{vatError}</small>}
        </label>
        <label className="field"><span>اعتبار پیش‌فرض پیش‌فاکتور (روز)</span>
          <input className="input" id="st-vd" inputMode="numeric" value={validDays} disabled={!canEdit}
            onChange={(event) => setEdits((prior) => ({ ...prior, validDays: event.target.value }))} />
        </label>
      </div>
      <h4 className="os-h4">سقف تخفیف هر نقش (٪)</h4>
      <div className="grid4">
        {CAP_ROLES.map((role) => (
          <label className="field" key={role}><span>{ROLE_LABELS[role]}</span>
            <input className="input" data-cap={role} inputMode="numeric" disabled={!canEdit}
              value={edits.caps?.[role] ?? toDisplay(s.discountCap?.[role] ?? 0)}
              onChange={(event) => setCap(role, event.target.value)} />
          </label>
        ))}
      </div>
      {canEdit ? (
        <div className="os-bar">
          <button type="submit" className="btn btn-primary" data-ssave disabled={saveMutation.isPending}>
            <Icon name="checkCircle" size="icon-sm" /> ذخیره تنظیمات
          </button>
        </div>
      ) : null}
    </form>
  );
}
