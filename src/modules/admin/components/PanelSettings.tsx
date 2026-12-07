"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@core/errors";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { ROLE_LABELS } from "@core/permissions";
import { toEnDigits } from "@core/formatting";

const salesRoles = ["sales", "salesManager", "management", "finance"] as const;
type SalesRole = (typeof salesRoles)[number];
type SalesData = { caps: Partial<Record<SalesRole, number | null>> };
type ContactsData = { items: string[]; rev: number | null };

export function PanelSettings({ mode }: { mode: "sales-settings" | "contact-roles" }) {
  const me = useMeQuery();
  const sales = mode === "sales-settings";
  const allowed = me.data?.permissions.includes(sales ? "admin.settings" : "admin.lists") ?? false;
  const query = useQuery({
    queryKey: queryKeys.admin.panelSetting(mode),
    enabled: allowed,
    queryFn: () => apiFetch<SalesData | ContactsData>("/api/admin/" + mode),
  });
  if (me.isLoading || query.isLoading) return <LoadingState label="بارگذاری تنظیمات…" />;
  if (!allowed) return <ErrorState message="دسترسی به تنظیمات را ندارید." />;
  if (query.isError)
    return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;
  return (
    <div className="demo-products">
      <header className="page-head">
        <div className="title-group">
          <h1>{sales ? "تنظیمات فروش" : "سمت‌های مخاطبان"}</h1>
        </div>
      </header>
      {"caps" in query.data ? (
        <SalesForm data={query.data} />
      ) : (
        <ContactRolesForm
          data={query.data}
          reload={async () => (await query.refetch()).isSuccess}
        />
      )}
    </div>
  );
}

function useSave(mode: "sales-settings" | "contact-roles") {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (input: unknown) =>
      apiFetch<SalesData | ContactsData>("/api/admin/" + mode, { method: "PUT", json: input }),
    onSuccess: (data) => {
      client.setQueryData(queryKeys.admin.panelSetting(mode), data);
      void client.invalidateQueries({
        queryKey: mode === "sales-settings" ? queryKeys.admin.settings() : queryKeys.admin.lists(),
      });
      toast.push("تنظیمات ذخیره شد.", "success");
    },
  });
}

function SalesForm({ data }: { data: SalesData }) {
  const [draft, setDraft] = useState<Partial<Record<SalesRole, string>>>({});
  const save = useSave("sales-settings");
  const value = (role: SalesRole) => draft[role] ?? String(data.caps[role] ?? 0);
  return (
    <form
      className="access-form"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(
          Object.fromEntries(salesRoles.map((role) => [role, Number(toEnDigits(value(role)))])),
          { onSuccess: () => setDraft({}) },
        );
      }}
    >
      <section className="card access-form">
        <h2>سقف تخفیف پیش‌فاکتور</h2>
        <div className="access-grid">
          {salesRoles.map((role) => (
            <label key={role}>
              {ROLE_LABELS[role]} (درصد)
              <input
                name={role}
                className="input"
                type="number"
                min={0}
                max={100}
                step={0.01}
                required
                value={value(role)}
                onChange={(event) => setDraft((old) => ({ ...old, [role]: event.target.value }))}
              />
            </label>
          ))}
        </div>
      </section>
      <p role="status" className={save.isError ? "field-error" : undefined}>
        {save.isError ? save.error.message : save.isSuccess ? "تنظیمات ذخیره شد." : ""}
      </p>
      <button className="btn primary" disabled={save.isPending}>
        ذخیره تنظیمات
      </button>
    </form>
  );
}

type ContactField = { id: string; value: string };

function ContactRolesForm({
  data,
  reload,
}: {
  data: ContactsData;
  reload: () => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<{ fields: ContactField[]; rev: ContactsData["rev"] } | null>(
    null,
  );
  const [reloading, setReloading] = useState(false);
  const fields = draft?.fields ?? data.items.map((value, index) => ({ id: String(index), value }));
  const rev = draft ? draft.rev : data.rev;
  const edit = (fields: ContactField[]) => setDraft({ fields, rev });
  const save = useSave("contact-roles");
  const conflicted = save.error instanceof ApiError && save.error.code === "CONFLICT";
  return (
    <form
      className="access-form"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(
          { items: fields.map((field) => field.value), rev },
          { onSuccess: () => setDraft(null) },
        );
      }}
    >
      <section className="card access-form">
        <h2>سمت‌های مخاطبان مشتری</h2>
        <div data-group="contactRoles">
          {fields.map((field) => (
            <div key={field.id} className="access-filters" data-row="">
              <label>
                عنوان سمت
                <input
                  name="title"
                  required
                  maxLength={80}
                  className="input"
                  value={field.value}
                  onChange={(event) =>
                    edit(
                      fields.map((item) =>
                        item.id === field.id ? { ...item, value: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
              <button
                type="button"
                className="btn subtle"
                data-remove=""
                onClick={() => edit(fields.filter((item) => item.id !== field.id))}
              >
                حذف ردیف
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn subtle"
          data-add=""
          onClick={() => edit([...fields, { id: crypto.randomUUID(), value: "" }])}
        >
          {"\uFF0B افزودن سمت"}
        </button>
      </section>
      <p role="status" className={save.isError ? "field-error" : undefined}>
        {save.isError ? save.error.message : save.isSuccess ? "تنظیمات ذخیره شد." : ""}
      </p>
      {conflicted ? (
        <button
          className="btn subtle"
          type="button"
          disabled={reloading}
          onClick={async () => {
            setReloading(true);
            try {
              if (await reload()) {
                setDraft(null);
                save.reset();
              }
            } finally {
              setReloading(false);
            }
          }}
        >
          بارگذاری دوباره
        </button>
      ) : null}
      <button className="btn primary" disabled={save.isPending || conflicted}>
        ذخیره تنظیمات
      </button>
    </form>
  );
}
