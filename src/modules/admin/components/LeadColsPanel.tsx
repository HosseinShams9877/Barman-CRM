"use client";

import { useState } from "react";
import { ErrorState, LoadingState } from "@components/feedback";
import { useLeadColsQuery, useSaveLeadColsMutation } from "../hooks/useAdmin";
import { LEADCOLS_DEFAULT_COLOR } from "../constants/leadcols";
import {
  leadSettingsStages,
  type LeadColumn,
  type LeadRule,
  type LeadSettings,
} from "../schemas/lead-settings.schema";
import { stageLabel } from "@modules/leads/constants/STAGE";

const schedules = [
  ["none", "بدون زمان‌بندی خودکار"],
  ["calendar", "باز کردن تقویم برای کارشناس"],
  ["delay", "ثبت پیگیری بعد از چند روز"],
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
  const editRule = (index: number, patch: Partial<LeadRule>) =>
    setRules(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  const destinations = columns.map((column) => ({
    key: column.stage + ":" + column.key,
    label: stageLabel(column.stage) + " ← " + (column.label || "ستون جدید"),
  }));

  return (
    <form
      className="access-form lead-settings-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canEdit || save.isPending) return;
        save.mutate(
          {
            columns,
            rules: rules.map((rule) => ({
              ...rule,
              action: rule.schedule === "none" ? "" : rule.action,
              days: rule.schedule === "delay" ? rule.days : 0,
            })),
          },
          { onSuccess: () => setDraft(null) },
        );
      }}
    >
      <section className="card access-form">
        <h2>بعد از ثبت نتیجه تماس چه اتفاقی بیفتد؟</h2>
        <p className="hint">
          مثلاً برای «درخواست تماس دوباره» تقویم را باز کنید و کارت را پس از ذخیره به ستون «تماس
          دوباره» بفرستید. انتقال در همان مرحله یا از سرنخ اولیه به فرصت تجاری انجام می‌شود.
        </p>
        <div data-group="outcomes">
          {rules.map((rule, index) => (
            <div className="lead-rule" data-row="" key={index}>
              <label>
                نتیجه تماس
                <input
                  name="title"
                  className="input"
                  required
                  maxLength={80}
                  disabled={!canEdit}
                  value={rule.title}
                  onChange={(event) => editRule(index, { title: event.target.value })}
                />
              </label>
              <label>
                بعد از انتخاب نتیجه
                <select
                  name="schedule"
                  className="select"
                  disabled={!canEdit}
                  value={rule.schedule}
                  onChange={(event) =>
                    editRule(index, { schedule: event.target.value as LeadRule["schedule"] })
                  }
                >
                  {schedules.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                بعد از ذخیره، انتقال کارت به
                <select
                  name="destination"
                  className="select"
                  disabled={!canEdit}
                  value={rule.destination}
                  onChange={(event) => editRule(index, { destination: event.target.value })}
                >
                  <option value="">کارت در ستون فعلی بماند</option>
                  {destinations.map(({ key, label }) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                  {rule.destination && !destinations.some(({ key }) => key === rule.destination) ? (
                    <option value={rule.destination}>ستون حذف شده · مقصد را تغییر دهید</option>
                  ) : null}
                </select>
              </label>
              {canEdit ? (
                <button
                  type="button"
                  className="btn subtle"
                  data-remove=""
                  onClick={() => setRules(rules.filter((_, i) => i !== index))}
                >
                  حذف ردیف
                </button>
              ) : null}
              <div className="lead-rule-follow" hidden={rule.schedule === "none"}>
                <label>
                  عنوان پیگیری
                  <input
                    name="action"
                    className="input"
                    maxLength={100}
                    placeholder="مثلاً تماس دوباره"
                    value={rule.action}
                    disabled={!canEdit}
                    onChange={(event) => editRule(index, { action: event.target.value })}
                  />
                </label>
                <div data-delay="" hidden={rule.schedule !== "delay"}>
                  <label>
                    تعداد روز تا پیگیری (۰ یعنی امروز)
                    <input
                      name="days"
                      className="input"
                      type="number"
                      min={0}
                      max={365}
                      disabled={!canEdit || rule.schedule !== "delay"}
                      value={rule.days}
                      onChange={(event) => editRule(index, { days: Number(event.target.value) })}
                    />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
        {canEdit ? (
          <button
            type="button"
            className="btn subtle"
            data-add=""
            onClick={() =>
              setRules([
                ...rules,
                { title: "", schedule: "none", destination: "", action: "", days: 0 },
              ])
            }
          >
            {"\uFF0B افزودن نتیجه"}
          </button>
        ) : null}
      </section>
      {leadSettingsStages.map((stage) => (
        <section className="card access-form" key={stage}>
          <h2>{stageLabel(stage)}</h2>
          <div data-group={stage}>
            {columns.map((column, index) =>
              column.stage === stage ? (
                <div className="access-filters" data-row="" data-id={column.key} key={column.key}>
                  <label>
                    عنوان ستون
                    <input
                      name="title"
                      className="input"
                      required
                      maxLength={80}
                      disabled={!canEdit}
                      value={column.label}
                      onChange={(event) =>
                        setColumns(
                          columns.map((entry, i) =>
                            i === index ? { ...entry, label: event.target.value } : entry,
                          ),
                        )
                      }
                    />
                  </label>
                  {canEdit ? (
                    <button
                      type="button"
                      className="btn subtle"
                      data-remove=""
                      onClick={() => setColumns(columns.filter((_, i) => i !== index))}
                    >
                      حذف ردیف
                    </button>
                  ) : null}
                </div>
              ) : null,
            )}
          </div>
          {canEdit ? (
            <button
              type="button"
              className="btn subtle"
              data-add=""
              onClick={() =>
                setColumns([
                  ...columns,
                  {
                    stage,
                    key: crypto.randomUUID(),
                    label: "",
                    color: LEADCOLS_DEFAULT_COLOR,
                  },
                ])
              }
            >
              {"\uFF0B افزودن ستون"}
            </button>
          ) : null}
        </section>
      ))}
      <p role="status" className={save.isError ? "field-error" : undefined}>
        {save.isError ? save.error.message : save.isSuccess && !draft ? "تنظیمات ذخیره شد." : ""}
      </p>
      {canEdit ? (
        <button className="btn primary" disabled={save.isPending}>
          ذخیره تنظیمات
        </button>
      ) : null}
    </form>
  );
}
