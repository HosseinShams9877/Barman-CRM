"use client";
import { useState } from "react";
import { Button, Card, DataTable, Dialog } from "@components/ui";
import { PageHeader } from "@components/shared/PageHeader";
import { ErrorState, LoadingState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useDepotLocations, useSaveDepotLocation } from "../hooks/useDepotLocations";
import type { DepotLocationRow } from "../schemas/depot-location.schema";

type Selection = { kind: "new" | "edit" | "delete"; row?: DepotLocationRow };
export function DepotLocationsPanel() {
  const me = useMeQuery();
  const allowed = me.data?.roles.includes("depot") ?? false;
  const locations = useDepotLocations(allowed);
  const [dialog, setDialog] = useState<Selection | null>(null);
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!allowed) return <ErrorState message="دسترسی به تنظیمات دپو را ندارید." />;
  return <>
    <PageHeader title="تنظیمات دپو" icon="gear" />
    <Card>
      <div className="toolbar panel-filter-bar"><Button onClick={() => setDialog({ kind: "new" })}>تعریف جایگاه</Button></div>
      {locations.isLoading ? <LoadingState label="بارگذاری جایگاه‌ها…" /> : locations.isError
        ? <ErrorState message={locations.error.message} onRetry={() => void locations.refetch()} />
        : <DataTable caption="جایگاه‌های انبار دپو" rows={locations.data?.items ?? []} rowKey={(row) => row.id}
          empty="هنوز جایگاهی تعریف نشده است." columns={[
            { key: "name", header: "جایگاه", render: (row) => row.name },
            { key: "note", header: "توضیح", render: (row) => row.note || "—" },
            { key: "status", header: "وضعیت", render: (row) => row.disabled ? "غیرفعال" : "فعال" },
            { key: "actions", header: "اقدام", render: (row) => <div className="toolbar">
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "edit", row })}>ویرایش</Button>
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "delete", row })}>حذف</Button>
            </div> },
          ]} />}
    </Card>
    {dialog ? <LocationDialog selection={dialog} onClose={() => setDialog(null)} /> : null}
  </>;
}

function LocationDialog({ selection, onClose }: { selection: Selection; onClose: () => void }) {
  const { row, kind } = selection;
  const [name, setName] = useState(row?.name ?? "");
  const [note, setNote] = useState(row?.note ?? "");
  const [active, setActive] = useState(!row?.disabled);
  const save = useSaveDepotLocation();
  const title = { new: "تعریف جایگاه", edit: "ویرایش جایگاه", delete: "حذف جایگاه" }[kind];
  return (
    <Dialog open title={title} onClose={() => { if (!save.isPending) onClose(); }}>
      <form className="stack gap-4" onSubmit={(event) => {
        event.preventDefault();
        const input = { name, note, disabled: !active };
        save.mutate(!row ? { create: input } : kind === "delete"
          ? { action: "delete", id: row.id, version: row.version }
          : { action: "update", id: row.id, version: row.version, input }, { onSuccess: onClose });
      }}>
        {kind === "delete" ? <p>«{row?.name}» از فهرست جایگاه‌ها حذف می‌شود. نام آن در سوابق رسیدهای ثبت‌شده قابل مشاهده است.</p> : <>
          <label className="field">نام جایگاه<input className="input" placeholder="مثلاً جایگاه A" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field">توضیح اختیاری<input className="input" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label>
          {row ? <label><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> فعال برای رسیدهای جدید</label> : null}
        </>}
        {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
        <div><Button type="submit" variant={kind === "delete" ? "danger" : "primary"} isLoading={save.isPending}>{kind === "delete" ? "حذف جایگاه" : "ذخیره"}</Button></div>
      </form>
    </Dialog>
  );
}
