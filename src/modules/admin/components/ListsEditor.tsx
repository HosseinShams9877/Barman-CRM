"use client";

import { useState } from "react";
import { Icon } from "@components/ui/Icon";
import { ErrorState, LoadingState } from "@components/feedback";
import { useToast } from "@components/feedback";
import { ApiError } from "@core/errors";
import { LIST_KEYS, LIST_LABELS, linesToList, type ListKey } from "../constants/lists";
import { useListsQuery, useSaveListsMutation } from "../hooks/useAdmin";
import type { ListRevisions, ListRow } from "../services/lists.service";

type Props = {
  /** مجوز ویرایش (admin.lists) — فقط admin/management (FULL). */
  canEdit: boolean;
};

/**
 * ویرایشگر ۷ فهرست ثابت — PHASE_07 §۱۰ / دروازه خروج ۳.
 *
 * بازسازی admin.js:133: هر فهرست یک textarea با هر مورد در یک خط.
 * ذخیره همه فهرست‌ها با هم انجام می‌شود (admin.js:174).
 *
 * هنگام نخستین ویرایش، نسخه‌های دیده‌شده همراه متن فرم ثبت می‌شوند.
 */
export function ListsEditor({ canEdit }: Props) {
  const query = useListsQuery();
  const saveMutation = useSaveListsMutation();
  const toast = useToast();

  const [draft, setDraft] = useState<{ baseline: ListRow[]; edits: Partial<Record<ListKey, string>> }>();
  const baseline = draft?.baseline ?? query.data?.items;
  const textFor = (key: ListKey) => draft?.edits[key] ?? baseline?.find((row) => row.key === key)?.items.join("\n") ?? "";
  const saving = saveMutation.isPending || (saveMutation.error?.code === "CONFLICT" && query.isFetching);

  const save = (): void => {
    if (!baseline || saving) return;
    const lists = Object.fromEntries(LIST_KEYS.map((key) => [key, linesToList(textFor(key))]));
    const revisions = Object.fromEntries(baseline.map(({ key, rev }) => [key, rev])) as ListRevisions;
    saveMutation.mutate(
      { lists, revisions },
      {
        onSuccess: () => {
          setDraft(undefined);
          toast.push("فهرست‌ها ذخیره شد", "success");
        },
        onError: async (err) => {
          toast.push(err instanceof ApiError ? err.message : "خطای غیرمنتظره.", "danger");
          if (err instanceof ApiError && err.code === "CONFLICT") {
            const fresh = await query.refetch();
            if (fresh.isSuccess) setDraft((current) => current === draft ? undefined : current);
          }
        },
      },
    );
  };

  if (query.isLoading) return <LoadingState label="در حال بارگذاری فهرست‌ها…" />;
  if (query.isError) return <ErrorState message={query.error?.message ?? "خطا در بارگذاری."} />;
  return (
    <>
      <div className="ad-lists">
        {LIST_KEYS.map((key) => {
          const value = textFor(key);
          return (
            <section key={key} className="card os-sec">
              <h3><Icon name="list" size="icon-sm" /> {LIST_LABELS[key]}</h3>
              <textarea
                className="input"
                rows={7}
                data-list={key}
                aria-label={LIST_LABELS[key]}
                disabled={!canEdit || saving}
                value={value}
                onChange={(event) => {
                  if (!baseline) return;
                  const text = event.target.value;
                  setDraft((previous) => ({
                    baseline: previous?.baseline ?? baseline,
                    edits: { ...previous?.edits, [key]: text },
                  }));
                }}
              />
              <small className="hint">هر مورد در یک خط</small>
            </section>
          );
        })}
      </div>
      {canEdit ? (
        <div className="os-bar">
          <button type="button" className="btn btn-primary" data-lsave="" onClick={save} disabled={saving}>
            <Icon name="checkCircle" size="icon-sm" />
            ذخیره فهرست‌ها
          </button>
        </div>
      ) : null}
    </>
  );
}
