"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { toFaDigits } from "@core/formatting";
import { LEAD_LINES, type LeadLineKey } from "../constants/LINE";
import { useCreateLeadMutation, useImportLeadsMutation } from "../hooks/useLeadMutations";
import { leadImportRequestSchema, type ImportResult } from "../schemas/import.schema";
import { createLeadSchema } from "../schemas/lead.schema";

export function SalesLeadIntake({ initialLine, sources, roles, onClose, onCreated }: {
  initialLine: LeadLineKey;
  sources: readonly string[];
  roles: readonly string[];
  onClose: () => void;
  onCreated: (line: LeadLineKey) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const create = useCreateLeadMutation();
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog id="details" className="lead-action-dialog" ref={dialog} aria-labelledby="dialog-title"
    onClose={onClose} onCancel={(event) => { if (create.isPending) event.preventDefault(); }}>
    <div className="dialog-head"><h2 id="dialog-title">سرنخ جدید</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" disabled={create.isPending} onClick={close}>×</button>
    </div>
    <form onInput={() => setError("")} onSubmit={(event) => {
      event.preventDefault();
      if (create.isPending) return;
      const form = new FormData(event.currentTarget);
      const values = Object.fromEntries(form);
      const parsed = createLeadSchema.safeParse({ phone: values.phone, source: values.src, line: values.line, note: values.note,
        intake: { name: values.name, kind: values.kind, contact: values.contact, role: values.role, sourceNote: values.srcNote } });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "اطلاعات سرنخ معتبر نیست.");
        return;
      }
      create.mutate(parsed.data, { onError: (failure) => setError(failure.message), onSuccess: () => onCreated(parsed.data.line) });
    }}>
      <div className="dialog-body">
        <div className="lead-form-grid">
          <label className="field">شماره تماس<input name="phone" required inputMode="tel" maxLength={32} autoFocus /></label>
          <label className="field">منبع ورود<select name="src" required defaultValue="">
            <option value="">انتخاب کنید</option>{sources.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label className="field">خط محصول<select name="line" required defaultValue={initialLine}>
            <option value="">انتخاب کنید</option>
            {LEAD_LINES.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="field">نام شخص یا شرکت<input name="name" maxLength={192} /></label>
          <label className="field">نوع مشتری<select name="kind" defaultValue="person">
            <option value="person">شخص</option><option value="company">شرکت / مجموعه</option>
          </select></label>
          <label className="field">نام مخاطب<input name="contact" maxLength={100} /></label>
          <label className="field">سمت مخاطب<select name="role" defaultValue="">
            <option value="" />{roles.map((role) => <option key={role}>{role}</option>)}
          </select></label>
          <label className="field">توضیح منبع<input name="srcNote" maxLength={500} /></label>
        </div>
        <label className="field">یادداشت اولیه<textarea name="note" rows={2} maxLength={2048} /></label>
        <p className="error hint" data-error role="alert" hidden={!error}>{error}</p>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn subtle" data-close disabled={create.isPending} onClick={close}>انصراف</button>
        <button type="submit" className="btn primary" disabled={create.isPending}>ثبت سرنخ</button>
      </div>
    </form>
  </dialog>;
}

export function SalesLeadBulkIntake({ initialLine, sources, onClose, onImported }: {
  initialLine: LeadLineKey;
  sources: readonly string[];
  onClose: () => void;
  onImported: (line: LeadLineKey) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState<ImportResult | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const importNumbers = useImportLeadsMutation();
  const close = () => dialog.current?.close();
  const ready = review?.rows.filter((row) => row.ok).length ?? 0;
  const status = (row: ImportResult["rows"][number]) => row.ok ? "آماده" : row.error?.includes("تکرار") ? "تکراری" : "نامعتبر";
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog id="details" className="lead-action-dialog" ref={dialog} aria-labelledby="dialog-title" onClose={onClose}
    onCancel={(event) => { if (importNumbers.isPending) event.preventDefault(); }}>
    <div className="dialog-head"><h2 id="dialog-title">{result ? "نتیجه ورود گروهی" : "ورود گروهی شماره‌ها"}</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={close} disabled={importNumbers.isPending}>×</button>
    </div>
    {result ? <div className="dialog-body">
      <p>{toFaDigits(result.created)} شماره ثبت شد و {toFaDigits(result.failed)} شماره نیازمند اصلاح است.</p>
      {result.rows.filter((row) => !row.ok).map((row) => <p key={row.row}><bdi>{toFaDigits(row.phone)}</bdi> · {status(row)}</p>)}
    </div> : <form onChange={() => { setReview(null); setError(""); }} onSubmit={(event) => {
      event.preventDefault();
      if (importNumbers.isPending) return;
      const fields = new FormData(event.currentTarget);
      const preview = !ready;
      const parsed = leadImportRequestSchema.safeParse({ numbers: fields.get("numbers"), source: fields.get("src"),
        line: fields.get("line"), preview });
      if (!parsed.success || !("numbers" in parsed.data)) {
        setError("منبع ورود و شماره‌ها را بررسی کنید.");
        return;
      }
      importNumbers.mutate(parsed.data, {
        onError: (failure) => setError(failure.message),
        onSuccess: (response) => {
          if (preview) setReview(response);
          else { setResult(response); onImported(parsed.data.line); }
        },
      });
    }}>
      <div className="dialog-body">
        <div className="lead-form-grid">
          <label className="field">منبع ورود<select name="src" required defaultValue="" disabled={importNumbers.isPending}>
            <option value="">انتخاب کنید</option>{sources.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label className="field">خط محصول<select name="line" required defaultValue={initialLine} disabled={importNumbers.isPending}>
            <option value="">انتخاب کنید</option>{LEAD_LINES.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        <label className="field">شماره‌ها، هر شماره در یک خط<textarea name="numbers" rows={4} maxLength={12_000}
          required disabled={importNumbers.isPending} /></label>
        <div id="bulk-review" aria-live="polite">
          {review && <><p className="hint">{toFaDigits(ready)} آماده · {toFaDigits(review.failed)} نیازمند اصلاح</p>
            <ul className="lead-review">{review.rows.map((row) => <li key={row.row}><bdi>{toFaDigits(row.phone)}</bdi> · {status(row)}</li>)}</ul>
          </>}
        </div>
        <p className="error hint" data-error role="alert" hidden={!error}>{error}</p>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn subtle" data-close disabled={importNumbers.isPending} onClick={close}>انصراف</button>
        <button type="submit" className="btn primary" disabled={importNumbers.isPending}>{ready ? "ثبت شماره‌های آماده" : "بازبینی شماره‌ها"}</button>
      </div>
    </form>}
  </dialog>;
}
