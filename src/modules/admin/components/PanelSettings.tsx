"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card } from "@components/ui";
import { PageHeader } from "@components/shared/PageHeader";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { ROLE_LABELS } from "@core/permissions";
import { toEnDigits } from "@core/formatting";

const salesRoles = ["sales", "salesManager", "management", "finance"] as const;
type SalesRole = typeof salesRoles[number];
type SalesData = { caps: Partial<Record<SalesRole, number | null>> };
type ContactsData = { items: string[] };

export function PanelSettings({ mode }: { mode: "sales-settings" | "contact-roles" }) {
  const me = useMeQuery();
  const sales = mode === "sales-settings";
  const allowed = me.data?.permissions.includes(sales ? "admin.settings" : "admin.lists") ?? false;
  const query = useQuery({ queryKey: queryKeys.admin.panelSetting(mode), enabled: allowed,
    queryFn: () => apiFetch<SalesData | ContactsData>("/api/admin/" + mode),
  });
  if (me.isLoading || query.isLoading) return <LoadingState label="بارگذاری تنظیمات…" />;
  if (!allowed) return <ErrorState message="دسترسی به تنظیمات را ندارید." />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;
  return <>
    <PageHeader icon="gear" title={sales ? "تنظیمات فروش" : "سمت‌های مخاطبان"} />
    {"caps" in query.data ? <SalesForm data={query.data} /> : <ContactRolesForm data={query.data} />}
  </>;
}

function useSave(mode: "sales-settings" | "contact-roles") {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (input: unknown) => apiFetch<SalesData | ContactsData>("/api/admin/" + mode, { method: "PUT", json: input }),
    onSuccess: (data) => {
      client.setQueryData(queryKeys.admin.panelSetting(mode), data);
      void client.invalidateQueries({ queryKey: mode === "sales-settings" ? queryKeys.admin.settings() : queryKeys.admin.lists() });
      toast.push("تنظیمات ذخیره شد.", "success");
    },
  });
}

function SalesForm({ data }: { data: SalesData }) {
  const [draft, setDraft] = useState<Partial<Record<SalesRole, string>>>({});
  const save = useSave("sales-settings");
  const value = (role: SalesRole) => draft[role] ?? String(data.caps[role] ?? 0);
  return <Card>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      save.mutate(Object.fromEntries(salesRoles.map((role) => [role, Number(toEnDigits(value(role)))])), { onSuccess: () => setDraft({}) });
    }}>
      <h2 className="h3">سقف تخفیف پیش‌فاکتور</h2>
      <div className="panel-numbering-grid">
        {salesRoles.map((role) => <label className="field" key={role}>{ROLE_LABELS[role]} (درصد)
          <input className="input" type="number" min={0} max={100} step={0.01} required value={value(role)} onChange={(event) =>
            setDraft((old) => ({ ...old, [role]: event.target.value }))} /></label>)}
      </div>
      {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
      <div><Button type="submit" isLoading={save.isPending}>ذخیره تنظیمات</Button></div>
    </form>
  </Card>;
}

function ContactRolesForm({ data }: { data: ContactsData }) {
  const [draft, setDraft] = useState<{ id: string; value: string }[] | null>(null);
  const fields = draft ?? data.items.map((value, index) => ({ id: String(index), value }));
  const save = useSave("contact-roles");
  return <Card>
    <form className="stack gap-4" onSubmit={(event) => {
      event.preventDefault();
      save.mutate(fields.map((field) => field.value), { onSuccess: () => setDraft(null) });
    }}>
      <h2 className="h3">سمت‌های مخاطبان مشتری</h2>
      {fields.map((field) => <div key={field.id} className="toolbar panel-filter-bar">
        <input aria-label="عنوان سمت" placeholder="عنوان سمت" required maxLength={80} className="input" value={field.value}
          onChange={(event) => setDraft(fields.map((item) => item.id === field.id ? { ...item, value: event.target.value } : item))} />
        <Button variant="ghost" onClick={() => setDraft(fields.filter((item) => item.id !== field.id))}>حذف ردیف</Button>
      </div>)}
      <div className="toolbar">
        <Button variant="ghost" onClick={() => setDraft([...fields, { id: crypto.randomUUID(), value: "" }])}>افزودن سمت</Button>
        <Button type="submit" isLoading={save.isPending}>ذخیره تنظیمات</Button>
      </div>
      {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
    </form>
  </Card>;
}
