"use client";

import { useState } from "react";
import { Button, Card } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { useLeadColsQuery, useSaveLeadColsMutation } from "../hooks/useAdmin";
import { LEADCOLS_DEFAULT_COLOR } from "../constants/leadcols";
import { leadSettingsStages, type LeadColumn, type LeadRule, type LeadSettings } from "../schemas/lead-settings.schema";
import { stageLabel } from "@modules/leads/constants/STAGE";

const schedules = [
  ["none", "بدون زمان‌بندی خودکار"], ["calendar", "باز کردن تقویم برای کارشناس"], ["delay", "ثبت پیگیری بعد از چند روز"],
] as const;

export function LeadColsPanel({ canEdit }: { canEdit: boolean }) {
  const query = useLeadColsQuery();
  const save = useSaveLeadColsMutation();
  const [draft, setDraft] = useState<LeadSettings | null>(null);

  if (query.isLoading) return <LoadingState label="در حال خواندن تنظیمات…" />;
  if (query.isError) return <ErrorState message={query.error.message} />;
  if (!query.data) return null;

  const settings = draft ?? query.data;
  const { columns, rules } = settings;
  const setColumns = (value: LeadColumn[]) => setDraft({ ...settings, columns: value });
  const setRules = (value: LeadRule[]) => setDraft({ ...settings, rules: value });
  const editRule = (index: number, patch: Partial<LeadRule>) => setRules(rules.map((rule, i) => i === index ? { ...rule, ...patch } : rule));
  const destinations = columns.map((column) => ({ key: column.stage + ":" + column.key, label: stageLabel(column.stage) + " ← " + (column.label || "ستون جدید") }));

  return <form className="stack gap-4" onSubmit={(event) => {
    event.preventDefault();
    if (canEdit) save.mutate(settings, { onSuccess: () => setDraft(null) });
  }}>
    <Card className="stack gap-4">
      <h2 className="h3">بعد از ثبت نتیجه تماس چه اتفاقی بیفتد؟</h2>
      <p className="hint">انتقال در همان مرحله یا از سرنخ اولیه به فرصت تجاری انجام می‌شود.</p>
      {rules.map((rule, index) => (
        <div className="stack gap-2" key={index}>
          <div className="toolbar panel-filter-bar">
            <label className="field">نتیجه تماس<input className="input" required maxLength={80} disabled={!canEdit}
              value={rule.title} onChange={(event) => editRule(index, { title: event.target.value })} /></label>
            <label className="field">بعد از انتخاب نتیجه<select className="select" disabled={!canEdit}
              value={rule.schedule} onChange={(event) => editRule(index, { schedule: event.target.value as LeadRule["schedule"] })}>
              {schedules.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label className="field">بعد از ذخیره، انتقال کارت به<select className="select" disabled={!canEdit}
              value={rule.destination} onChange={(event) => editRule(index, { destination: event.target.value })}>
              <option value="">کارت در ستون فعلی بماند</option>
              {destinations.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              {rule.destination && !destinations.some(({ key }) => key === rule.destination) ?
                <option value={rule.destination}>ستون حذف شده · مقصد را تغییر دهید</option> : null}
            </select></label>
            {canEdit ? <Button variant="ghost" onClick={() => setRules(rules.filter((_, i) => i !== index))}>حذف ردیف</Button> : null}
          </div>
          {rule.schedule !== "none" ? <div className="toolbar panel-filter-bar">
            <label className="field">عنوان پیگیری<input className="input" maxLength={100} placeholder="مثلاً تماس دوباره"
              value={rule.action} disabled={!canEdit} onChange={(event) => editRule(index, { action: event.target.value })} /></label>
            {rule.schedule === "delay" ? <label className="field">تعداد روز تا پیگیری (۰ یعنی امروز)
              <input className="input" type="number" min={0} max={365} disabled={!canEdit} value={rule.days}
                onChange={(event) => editRule(index, { days: Number(event.target.value) })} /></label> : null}
          </div> : null}
        </div>
      ))}
      {canEdit ? <Button variant="ghost" onClick={() => setRules([...rules, { title: "", schedule: "none", destination: "", action: "", days: 0 }])}>+ افزودن نتیجه</Button> : null}
    </Card>
    {leadSettingsStages.map((stage) => (
      <Card className="stack gap-3" key={stage}>
        <h2 className="h3">{stageLabel(stage)}</h2>
        {columns.map((column, index) => column.stage === stage ? (
          <div className="toolbar panel-filter-bar" key={column.key}>
            <label className="field">عنوان ستون<input className="input" required maxLength={80} disabled={!canEdit} value={column.label}
              onChange={(event) => setColumns(columns.map((entry, i) => i === index ? { ...entry, label: event.target.value } : entry))} /></label>
            {canEdit ? <Button variant="ghost" onClick={() => setColumns(columns.filter((_, i) => i !== index))}>حذف ردیف</Button> : null}
          </div>
        ) : null)}
        {canEdit ? <Button variant="ghost" onClick={() => setColumns([...columns, {
          stage, key: crypto.randomUUID(), label: "", color: LEADCOLS_DEFAULT_COLOR,
        }])}>+ افزودن ستون</Button> : null}
      </Card>
    ))}
    {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
    {save.isSuccess && !draft ? <p role="status">تنظیمات ذخیره شد.</p> : null}
    {canEdit ? <div><Button type="submit" isLoading={save.isPending}>ذخیره تنظیمات</Button></div> : null}
  </form>;
}
