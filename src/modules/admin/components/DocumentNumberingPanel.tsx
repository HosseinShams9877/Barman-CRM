"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@components/feedback";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { toEnDigits } from "@core/formatting";
import { documentKinds, documentKindLabels, documentRulesSchema, type DocumentKind, type DocumentRules } from "@modules/settings/schemas/document-numbering.schema";
import { useMeQuery } from "@modules/auth/hooks/useAuth";

type Numbering = { rules: DocumentRules; counters: Record<string, number> };
type Draft = Record<DocumentKind, Record<"prefix" | "start" | "width", string>>;
const fields = [["prefix", "پیشوند"], ["start", "شروع از شماره"], ["width", "حداقل تعداد رقم"]] as const;

export function DocumentNumberingPanel() {
  const me = useMeQuery();
  const allowed = me.data?.permissions.includes("admin.settings") ?? false;
  const query = useQuery({ queryKey: queryKeys.admin.numbering(), enabled: allowed, queryFn: () => apiFetch<Numbering>("/api/admin/numbering") });
  if (me.isLoading || query.isLoading) return <LoadingState label="بارگذاری شماره‌گذاری…" />;
  if (!allowed) return <ErrorState message="دسترسی به تنظیمات شماره‌گذاری را ندارید." />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  return <div className="demo-products">
    <header className="page-head"><div className="title-group"><h1>شماره‌گذاری و کدها</h1></div></header>
    <RulesForm data={query.data} />
  </div>;
}

function RulesForm({ data }: { data: Numbering }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<Partial<Draft>>({});
  const [error, setError] = useState("");
  const save = useMutation({ mutationFn: (rules: DocumentRules) => apiFetch<Numbering>("/api/admin/numbering", { method: "PUT", json: rules }),
    onSuccess: (result) => {
      client.setQueryData(queryKeys.admin.numbering(), result);
      setDraft({});
    },
  });
  function current(key: DocumentKind) {
    const rule = data.rules[key];
    return draft[key] ?? { prefix: rule.prefix, start: String(rule.start), width: String(rule.width) };
  }
  return <form className="card access-form invoice-numbering" onSubmit={(event) => {
      event.preventDefault();
      setError("");
      const rules = documentRulesSchema.safeParse(Object.fromEntries(documentKinds.map((key) => [key, current(key)])));
      if (!rules.success) { setError(rules.error.issues.at(-1)?.message ?? "قواعد شماره‌گذاری معتبر نیست."); return; }
      save.mutate(rules.data);
    }}>
      <p className="hint">الگوها برای ثبت‌های جدید اعمال می‌شوند. شماره‌ها و کدهای قبلی حفظ می‌شوند.</p>
      {documentKinds.map((key) => {
        const rule = current(key);
        const prefix = rule.prefix.trim().toUpperCase();
        const start = Number(toEnDigits(rule.start));
        const width = Number(toEnDigits(rule.width));
        const next = Math.max(start, (data.counters[prefix] ?? 0) + 1);
        const valid = /^[A-Z][A-Z_-]{0,11}$/.test(prefix) && Number.isInteger(start) && start >= 1
          && Number.isInteger(width) && width >= 1 && width <= 9 && next <= 999_999_999;
        return <fieldset key={key} className="card" data-series={key}>
          <legend><strong>{documentKindLabels[key]}</strong></legend>
          <div className="access-grid">
            {fields.map(([field, label]) => <label key={field}>{label}
              <input className="input" dir="ltr" required inputMode={field === "prefix" ? undefined : "numeric"}
                data-prefix={field === "prefix" ? "" : undefined} placeholder={field === "prefix" ? "F" : undefined}
                data-start={field === "start" ? "" : undefined} data-width={field === "width" ? "" : undefined}
                maxLength={field === "prefix" ? 12 : field === "start" ? 9 : 2} value={rule[field]}
                onChange={(event) => {
                  setError("");
                  if (!save.isPending) save.reset();
                  setDraft((prior) => ({ ...prior, [key]: { ...rule, [field]: event.target.value } }));
                }} />
            </label>)}
            <div className="field"><span>شمارهٔ بعدی</span><strong><bdi><output aria-label="شمارهٔ بعدی">{valid ? prefix + String(next).padStart(width, "0") : "—"}</output></bdi></strong></div>
          </div>
        </fieldset>;
      })}
      <p className={error || save.isError ? "field-error" : undefined} role="status">
        {error || save.error?.message || (save.isSuccess ? "تنظیمات شماره‌گذاری ذخیره شد." : "")}
      </p>
      <div><button className="btn primary" type="submit" disabled={save.isPending}>ذخیره تنظیمات</button></div>
    </form>;
}
