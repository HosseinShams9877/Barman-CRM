"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { MoneyInput, type Column } from "@components/ui";
import { ErrorState, LoadingState } from "@components/feedback";
import { formatTomanInput, parseTomanInputToRial } from "@core/formatting";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useStaff, useSaveStaff } from "../hooks/useStaff";
import {
  effectiveRates,
  payModes,
  type PayMode,
  type SaveStaff,
  type StaffDirectory,
  type StaffRates,
  type StaffMember,
  type StaffPosition,
} from "../schemas/staff.schema";

type Editor = { kind: "position"; item?: StaffPosition } | { kind: "employee"; item?: StaffMember };
type DisplayRow = StaffRates & {
  id: string;
  name: string;
  position?: string;
  mode: PayMode;
  editor: Editor;
};
const rateLabels = { hourly: "نرخ ساعتی", daily: "نرخ روزانه", fixed: "مبلغ ثابت" };
const editorRateLabels = { hourly: "نرخ هر ساعت", daily: "نرخ هر روز", fixed: "مبلغ ثابت" };
const rateKeys = ["hourly", "daily", "fixed"] as const;
// staff.js:12 — X.money: ارقام فارسی با جداکننده هزار فارسی.
const rateFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });

export function StaffPanel() {
  const me = useMeQuery();
  const allowed = me.data?.roles.some((role) => role === "admin" || role === "finance") ?? false;
  const query = useStaff(allowed);
  const [tab, setTab] = useState<Editor["kind"]>("employee");
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const data = query.data;
  const positions = tab === "position";
  const rows = !data
    ? []
    : positions
      ? data.positions.map<DisplayRow>((position) => ({
          ...position,
          editor: { kind: "position", item: position },
        }))
      : data.employees.flatMap<DisplayRow>((employee) => {
          const position = data.positions.find((entry) => entry.id === employee.positionId);
          return position
            ? [
                {
                  id: employee.id,
                  name: employee.name,
                  ...effectiveRates(employee, position),
                  editor: { kind: "employee", item: employee },
                },
              ]
            : [];
        });
  const filtered = rows.filter((row) =>
    [row.name, row.position].some((value) => value?.includes(search.trim())),
  );
  const columns: Column<DisplayRow>[] = [
    { key: "name", header: positions ? "سمت" : "نام کارمند", render: (row) => row.name },
    ...(!positions
      ? [{ key: "position", header: "سمت", render: (row: DisplayRow) => row.position }]
      : []),
    { key: "mode", header: "روش حقوق", render: (row) => payModes[row.mode] },
    ...rateKeys.map((key) => ({
      key,
      header: rateLabels[key],
      render: (row: DisplayRow) => (row[key] === null ? "—" : rateFormat.format(Math.round(row[key] / 10))),
    })),
    {
      key: "actions",
      header: "اقدام",
      render: (row) => (
        <button
          type="button"
          className="btn subtle"
          data-staff-edit={row.id}
          onClick={() => setEditor(row.editor)}
        >
          ویرایش
        </button>
      ),
    },
  ];
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!allowed) return <ErrorState message="دسترسی به پرونده کارکنان را ندارید." />;
  return (
    <div className="demo-products staff-workspace">
      <div className="page-head">
        <div className="title-group">
          <h1>کارکنان</h1>
        </div>
      </div>
      <section className="card staff-card">
        <div className="staff-header">
          <nav className="staff-tabs" aria-label="مدیریت کارکنان">
            <button
              className="btn"
              type="button"
              data-staff-tab="employees"
              aria-pressed={!positions}
              onClick={() => {
                setTab("employee");
                setSearch("");
              }}
            >
              کارکنان
            </button>
            <button
              className="btn"
              type="button"
              data-staff-tab="positions"
              aria-pressed={positions}
              onClick={() => {
                setTab("position");
                setSearch("");
              }}
            >
              سمت‌ها و نرخ‌های پیش‌فرض
            </button>
          </nav>
          <button
            className="btn primary"
            type="button"
            data-staff-edit=""
            onClick={() => setEditor({ kind: tab })}
          >
            {"\uFF0B "}{positions ? "تعریف سمت" : "افزودن کارمند"}
          </button>
        </div>
        <div className="staff-toolbar">
          <input
            className="input"
            type="search"
            aria-label="جست‌وجو"
            placeholder="جست‌وجوی نام یا سمت"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button
            className="btn subtle reset-toolbar"
            type="button"
            data-reset-toolbar=""
            onClick={() => setSearch("")}
          >
            پاک کردن فیلترها
          </button>
        </div>
        <div className="staff-table">
          {query.isLoading ? (
            <LoadingState label="بارگذاری کارکنان…" />
          ) : query.isError ? (
            <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          ) : filtered.length ? (
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map(({ key, header }) => (
                    <th key={key} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    {columns.map(({ key, header, render }) => (
                      <td key={key} data-label={typeof header === "string" ? header : undefined}>
                        <div>{render?.(row)}</div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="hint">موردی پیدا نشد.</p>
          )}
        </div>
      </section>
      {editor && data ? (
        <StaffEditor editor={editor} data={data} onClose={() => setEditor(null)} />
      ) : null}
    </div>
  );
}

function StaffEditor({
  editor,
  data,
  onClose,
}: {
  editor: Editor;
  data: StaffDirectory;
  onClose: () => void;
}) {
  const { item, kind } = editor;
  const [name, setName] = useState(item?.name ?? "");
  const [positionId, setPosition] = useState(
    editor.kind === "employee" ? (editor.item?.positionId ?? "") : "",
  );
  const [mode, setMode] = useState<PayMode | "">(
    item?.mode ?? (kind === "position" ? "fixed" : ""),
  );
  const [rates, setRates] = useState({
    hourly: typeof item?.hourly === "number" ? formatTomanInput(item.hourly) : "",
    daily: typeof item?.daily === "number" ? formatTomanInput(item.daily) : "",
    fixed: typeof item?.fixed === "number" ? formatTomanInput(item.fixed) : "",
  });
  const save = useSaveStaff();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const close = () => dialog.current?.close();
  const position = data.positions.find((entry) => entry.id === positionId);
  const title =
    kind === "position"
      ? item
        ? "ویرایش سمت"
        : "تعریف سمت"
      : item
        ? "ویرایش پرونده کارمند"
        : "افزودن کارمند";
  return (
    <dialog className="demo-products staff-edit-dialog" id="details" ref={dialog} aria-labelledby="dialog-title"
      onClose={onClose} onCancel={(event) => { if (save.isPending) event.preventDefault(); }}>
      <header className="dialog-head"><h2 id="dialog-title">{title}</h2>
        <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={close} disabled={save.isPending}>×</button>
      </header>
      <form
        className="dialog-body"
        onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending) return;
          const rate = (key: PayMode) =>
            rates[key] === "" ? null : parseTomanInputToRial(rates[key]);
          const base = {
            id: item?.id,
            name,
            hourly: rate("hourly"),
            daily: rate("daily"),
            fixed: rate("fixed"),
          };
          const input: SaveStaff =
            kind === "position"
              ? { ...base, kind, mode: mode || "fixed" }
              : { ...base, kind, mode: mode || null, positionId };
          save.mutate(input, { onSuccess: onClose });
        }}
      >
        <div className="staff-fields">
          <label className="field">
            {kind === "position" ? "عنوان سمت" : "نام و نام خانوادگی"}
            <input
              name="name"
              className="input"
              maxLength={100}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {kind === "employee" ? (
            <label className="field">
              سمت
              <select
                name="positionId"
                className="select"
                value={positionId}
                required
                onChange={(event) => setPosition(event.target.value)}
              >
                <option value="">انتخاب کنید</option>
                {data.positions.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="field">
            روش پیش‌فرض حقوق
            <select
              name="mode"
              className="select"
              value={mode}
              onChange={(event) => setMode(event.target.value as PayMode | "")}
            >
              {kind === "employee" ? <option value="">طبق سمت</option> : null}
              {Object.entries(payModes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {rateKeys.map((key) => (
            <MoneyInput
              key={key}
              name={key}
              label={editorRateLabels[key] + " (تومان)"}
              value={rates[key]}
              placeholder={
                typeof position?.[key] === "number"
                  ? formatTomanInput(position[key])
                  : kind === "employee"
                    ? "طبق سمت"
                    : undefined
              }
              onChange={(value) => setRates((prior) => ({ ...prior, [key]: value }))}
            />
          ))}
        </div>
        {kind === "employee" ? (
          <p className="hint">برای استفاده از نرخ سمت، نرخ شخصی را خالی بگذارید.</p>
        ) : null}
        <p className="error" role="alert">{save.error?.message ?? ""}</p>
        <footer className="actions">
          <button className="btn primary" type="submit" disabled={save.isPending}>ذخیره</button>
          <button className="btn" type="button" data-close onClick={close} disabled={save.isPending}>انصراف</button>
        </footer>
      </form>
    </dialog>
  );
}
