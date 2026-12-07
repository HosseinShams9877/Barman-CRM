"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { Icon } from "@components/ui/Icon";
import { useLeadColsQuery } from "@modules/admin/hooks/useAdmin";
import { invoiceDate } from "@modules/orders/lib/invoiceDisplay";
import { toFaDigits } from "@core/formatting";
import { stageLabel } from "../constants/STAGE";
import { FOLLOWUP_RESULTS } from "../constants/lists";
import { useAddFollowupMutation } from "../hooks/useLeadMutations";
import { createFollowupSchema } from "../schemas/lead.schema";

const tehranTime = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });

export function SalesLeadFollowup({ id, name, phone, stage, initialNote, lastAt, lastResult, lastNote, onClose }: {
  id: string;
  name: string;
  phone: string;
  stage: string;
  initialNote: string;
  lastAt: number | null;
  lastResult: string;
  lastNote: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState("");
  const [nextAt, setNextAt] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [error, setError] = useState("");
  const settings = useLeadColsQuery();
  const save = useAddFollowupMutation();
  const rules = settings.data?.rules ?? [];
  const rule = rules.find((entry) => entry.title === result);
  const destination = settings.data?.columns.find((entry) => entry.stage + ":" + entry.key === rule?.destination
    && (entry.stage === stage || (stage === "raw" && entry.stage === "opp")));
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const hint = [rule?.schedule === "calendar" ? "تاریخ پیگیری را از تقویم انتخاب کنید."
    : rule?.schedule === "delay" ? `پیگیری ${toFaDigits(rule.days)} روز بعد ثبت می‌شود.` : "",
  destination ? `بعد از ذخیره کارت به «${destination.label}» در ${stageLabel(destination.stage)} منتقل می‌شود.` : ""].filter(Boolean).join(" ");

  return <dialog id="details" className="lead-action-dialog" ref={dialog} aria-labelledby="dialog-title" onClose={onClose}
    onCancel={(event) => { if (save.isPending) event.preventDefault(); }}>
    <div className="dialog-head"><h2 id="dialog-title">ثبت پیگیری</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={close} disabled={save.isPending}>×</button></div>
    <form onInput={() => setError("")} onSubmit={(event) => {
      event.preventDefault();
      if (save.isPending) return;
      const values = new FormData(event.currentTarget);
      const parsed = createFollowupSchema.safeParse({ result, note: values.get("note"), nextAction: nextAction || undefined,
        nextTime: values.get("clock") || undefined, nextAt: nextAt || undefined });
      if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "اطلاعات پیگیری معتبر نیست."); return; }
      save.mutate({ id, data: parsed.data }, { onSuccess: close, onError: (failure) => setError(failure.message) });
    }}>
      <div className="dialog-body">
        <div className="dialog-context"><strong>{name}</strong>{phone && <a className="btn subtle lead-call"
          href={`tel:${phone}`} aria-label={`تماس با ${name}`}><Icon name="phone" /></a>}</div>
        <section className="lead-previous-call" aria-label="آخرین تماس">
          <div><strong>آخرین تماس</strong>{lastAt && <span className="muted">{invoiceDate(lastAt)}، {tehranTime.format(lastAt)}</span>}</div>
          {lastAt ? <><p><span className="pill">{lastResult || "پیگیری ثبت‌شده"}</span></p>
            <p className="lead-previous-note">{lastNote || "برای این تماس یادداشتی ثبت نشده است."}</p></>
            : <><p className="muted">هنوز تماسی برای این سرنخ ثبت نشده است.</p>
              {initialNote && <p className="lead-previous-note"><strong>یادداشت اولیه</strong> · {initialNote}</p>}</>}
        </section>
        <div className="lead-form-grid">
          <label className="field">نتیجه تماس<select name="result" required value={result} onChange={(event) => {
            const value = event.target.value;
            const nextRule = rules.find((entry) => entry.title === value);
            setResult(value);
            if (!nextAction || nextAction === rule?.action) setNextAction(nextRule?.action ?? "");
            if (nextRule?.schedule === "calendar") {
              const date = dialog.current?.querySelector<HTMLInputElement>("#lead-next");
              date?.focus();
              if (date && !date.getAttribute("aria-controls")) date.click();
            }
          }}><option value="">انتخاب کنید</option>{(settings.data ? rules.map(({ title }) => title) : FOLLOWUP_RESULTS)
            .map((title) => <option key={title}>{title}</option>)}</select></label>
          <label className="field">اقدام بعدی<input name="what" maxLength={100} placeholder="مثلاً تماس دوباره"
            value={nextAction} onChange={(event) => setNextAction(event.target.value)} /></label>
          <label className="field">تاریخ پیگیری بعدی<JalaliDatePicker id="lead-next" value={nextAt} onChange={setNextAt} disabled={save.isPending} /></label>
          <label className="field">ساعت تهران (اختیاری)<input name="clock" type="time" /></label>
        </div>
        <p className="hint" data-rule-preview hidden={!hint} aria-live="polite">{hint}</p>
        <label className="field">یادداشت تماس جدید<textarea name="note" rows={2} maxLength={2048} /></label>
        <p className="error hint" data-error role="alert" hidden={!error}>{error}</p>
      </div>
      <div className="dialog-actions"><button className="btn subtle" type="button" data-close onClick={close} disabled={save.isPending}>
        انصراف</button><button className="btn primary" type="submit" disabled={save.isPending || settings.isPending}>ذخیره پیگیری</button></div>
    </form>
  </dialog>;
}
