"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@components/ui/Icon";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { ErrorState, LoadingState, useToast } from "@components/feedback";
import { apiFetch } from "@core/api";
import { TEHRAN_UTC_OFFSET_MS } from "@core/calendar";
import { ApiError } from "@core/errors";
import { formatPhoneFa, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import { invoiceAmount, invoiceDate } from "@modules/orders/lib/invoiceDisplay";
import { financeChannels, financeResults, financeFollowupSchema, type FinanceFollowupInput } from "../schemas/followup.schema";
import type { FinanceFollowupRow } from "../services/followup.service";
import type { PanelDueRow } from "@modules/reports/services/panel-report.service";

const basePath = "/api/finance/followups";
const key = [...queryKeys.reports.all, "receivable-followups"] as const;

export function resultLabel(row: Pick<PanelDueRow, "latest">) {
  return row.latest ? financeResults[row.latest.result as keyof typeof financeResults] ?? "نتیجه نامشخص" : "پیگیری‌نشده";
}

export function nextFinanceAction(row: Pick<PanelDueRow, "latest">) {
  const result = row.latest;
  return [result?.promiseAt ? "وعده واریز " + toFaDigits(result.promiseAt) : "",
    result?.nextAt ? "پیگیری " + toFaDigits(result.nextAt) : "",
    result?.result === "declared" ? "بررسی مالی" : ""].filter(Boolean).join("، ") || "—";
}

export function FinanceHistoryDialog({ row, onClose }: { row: PanelDueRow; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const params = new URLSearchParams({ orderId: row.orderId, receivableId: row.id });
  const history = useQuery({ queryKey: [...key, row.orderId, row.id],
    queryFn: () => apiFetch<{ items: FinanceFollowupRow[] }>(basePath + "?" + params),
  });
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  const latest = history.data ? history.data.items[0] : row.latest;
  const nextDate = latest?.nextAt || latest?.promiseAt;
  const action = latest?.nextAt ? "پیگیری مجدد" : latest?.promiseAt ? "بررسی واریز"
    : latest?.result === "declared" ? "بررسی مالی" : "ثبت نشده";
  return <dialog id="details" className="due-history" ref={dialog} aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="dialog-head"><h2 id="dialog-title">سوابق پیگیری سررسید</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={onClose}>×</button>
    </header>
    <div className="dialog-body">
      <div className="due-history-band"><strong>{row.account}</strong><span>فاکتور <bdi>{row.reference}</bdi></span></div>
      <div className="due-history-band due-history-balance">
        <span>سررسید مورد پیگیری <strong>{toFaDigits(row.due)}</strong></span>
        <span>مانده سررسید <strong>{row.amount === undefined ? "—" : `${invoiceAmount(row.amount)} تومان`}</strong></span>
      </div>
      <div className="due-history-band"><span>اقدام بعدی <strong>{action}</strong></span>
        {nextDate ? <strong>{toFaDigits(nextDate)}</strong> : null}
      </div>
      <h3 className="due-history-title">مسیر پیگیری</h3>
      {history.isPending ? <LoadingState /> : history.isError ? <ErrorState message={history.error.message} />
        : !history.data.items.length ? <p className="empty-state">برای این سررسید هنوز پیگیری‌ای ثبت نشده است.</p>
        : <ol className="due-history-timeline">{[...history.data.items].reverse().map((entry, index) => {
          const channel = financeChannels[entry.channel as keyof typeof financeChannels];
          const phone = !channel || entry.channel === "phone";
          const clock = new Date(entry.at + TEHRAN_UTC_OFFSET_MS).toISOString().slice(11, 16);
          const negative = entry.result === "missed" || entry.result === "refused";
          return <li key={entry.id}><article className="due-history-entry">
            <header><strong className="due-history-number">{phone ? "تماس" : "پیگیری"} {toFaDigits(index + 1)}</strong>
              <span>{invoiceDate(entry.at)}، {toFaDigits(clock)}</span><span>{entry.actor}</span>
              <strong className={`pill due-result${negative ? " negative" : ""}`}>{resultLabel({ latest: entry })}</strong>
            </header>
            {phone ? null : <p><span>روش ارتباط</span> {channel}</p>}
            {entry.contact ? <p><span>مخاطب</span> {entry.contact}</p> : null}
            {entry.note ? <p><span>خلاصه گفت‌وگو</span> {entry.note}</p> : null}
            {entry.promiseAt ? <p><span>تاریخ وعده مشتری</span> <strong>{toFaDigits(entry.promiseAt)}</strong></p> : null}
            {entry.nextAt ? <p><span>پیگیری بعدی</span> <strong>{toFaDigits(entry.nextAt)}</strong></p> : null}
          </article></li>;
        })}</ol>}
    </div>
  </dialog>;
}

export function SalesFinanceFollowups() {
  const query = useQuery({ queryKey: key, queryFn: () => apiFetch<{ items: PanelDueRow[]; roles: string[] }>(basePath) });
  const [selected, setSelected] = useState<PanelDueRow | null>(null);
  const rows = [...(query.data?.items ?? [])].sort((a, b) => Number(Boolean(a.latest)) - Number(Boolean(b.latest)));
  const columns = ["مشتری", "شماره فاکتور", "مانده سررسید", "آخرین پیگیری", "اقدام"];
  return <section className="card" aria-labelledby="due-title">
    <div className="section-head"><h2 id="due-title">سررسیدهای امروز</h2><div className="pills" id="counts">
      <span className="pill">{toFaDigits(rows.length)} سررسید</span>
      <span className="pill amber">{toFaDigits(rows.filter((row) => !row.latest).length)} پیگیری‌نشده</span>
    </div></div>
    <div id="due-content" aria-live="polite">
      {query.isPending ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : !rows.length ? <p className="empty-state">برای امروز سررسید بازی ندارید</p>
        : <div className="due-table-scroll"><table className="data-table"><thead><tr>
          {columns.map((label) => <th key={label} scope="col">{label}</th>)}
        </tr></thead><tbody>{rows.map((row, index) => {
          const cells = [
            <strong key="account">{row.account}</strong>, <bdi key="reference">{row.reference}</bdi>,
            <span key="amount"><bdi className="money">{invoiceAmount(row.amount)}</bdi><small className="report-unit">تومان</small></span>,
            <span key="followup" className={row.latest ? "pill" : "pill amber"}>{resultLabel(row)}</span>,
            <div key="actions" className="actions">
              <PhoneLink row={row} />
              <button className="btn" type="button" data-row={index} onClick={() => setSelected(row)}>ثبت نتیجه</button>
            </div>,
          ];
          return <tr key={`${row.orderId}:${row.id}`}>{columns.map((label, col) => <td data-label={label} key={label}><div>{cells[col]}</div></td>)}</tr>;
        })}</tbody></table></div>}
    </div>
    {selected ? <FinanceFollowupDialog row={selected} roles={query.data?.roles ?? []} onClose={() => setSelected(null)} /> : null}
  </section>;
}

function PhoneLink({ row }: { row: PanelDueRow }) {
  return row.phone ? <a className="btn" href={"tel:" + row.phone.replace(/[^+\d]/g, "")}
    aria-label={`تماس با ${row.account}`}><Icon name="phone" /> تماس</a> : <span className="muted">شماره تماس ندارد</span>;
}

function FinanceFollowupDialog({ row, roles, onClose }: { row: PanelDueRow; roles: string[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [result, setResult] = useState<FinanceFollowupInput["result"] | "">("");
  const [contactId, setContactId] = useState("");
  const [promiseAt, setPromiseAt] = useState("");
  const [nextAt, setNextAt] = useState("");
  const [error, setError] = useState("");
  const adding = contactId === "__new";
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  const save = useMutation({
    mutationFn: (input: FinanceFollowupInput) => apiFetch(basePath, { method: "POST", json: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      if (adding) void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      toast.push("نتیجه ارتباط ذخیره شد.", "success");
      onClose();
    },
    onError: (failure) => setError(failure instanceof ApiError
      ? Object.values(failure.fields ?? {})[0] ?? failure.message
      : "ذخیره نتیجه انجام نشد. وضعیت سررسید را بررسی کنید."),
  });
  const noteLabel = result === "delay" ? "توضیح مشتری" : result === "refused" ? "توضیح پاسخ مشتری"
    : result === "declared" ? "توضیح یا مرجع اعلام‌شده" : "یادداشت";
  return <dialog className="followup-dialog" id="details" ref={dialog} aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="dialog-head"><h2 id="dialog-title">ثبت نتیجه ارتباط</h2>
      <button type="button" className="btn subtle" data-close aria-label="بستن" onClick={onClose}>×</button>
    </div>
    <form id="followup-form" onInput={() => setError("")} onSubmit={(event) => {
        event.preventDefault();
        if (!result || save.isPending) return;
        const form = new FormData(event.currentTarget);
        const read = (key: string) => String(form.get(key) ?? "");
        const command = { orderId: row.orderId, receivableId: row.id, result, channel: read("channel"), note: read("note"),
          ...(adding ? { newContact: { name: read("contactName"), role: read("contactRole"), phone: read("contactPhone") } }
            : contactId ? { contactId } : {}),
          ...(result === "promise" && promiseAt ? { promiseAt } : {}), ...(nextAt ? { nextAt } : {}) };
        const parsed = financeFollowupSchema.safeParse(command);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "ورودی نامعتبر است.");
          return;
        }
        save.mutate(parsed.data);
      }}>
      <div className="dialog-body">
        <div className="dialog-context"><div>
          <h3>{row.account}</h3><p className="muted">فاکتور <bdi>{row.reference}</bdi> · {toFaDigits(row.due)}</p>
          <strong>{invoiceAmount(row.amount)} تومان</strong>
        </div><PhoneLink row={row} /></div>
        <fieldset className="followup-contact">
          <legend>با چه کسی ارتباط داشتید؟</legend>
          <label className="field">مخاطب پرونده
            <select id="followup-contact" value={contactId} onChange={(event) => setContactId(event.target.value)}>
              <option value="">انتخاب مخاطب</option>
              {row.contacts.map(({ id, name, role, phone }) =>
                <option value={id} key={id}>{[name, role, formatPhoneFa(phone)].filter(Boolean).join(" · ")}</option>)}
              <option value="__new">{"\uFF0B افزودن مخاطب به پرونده"}</option>
            </select>
          </label>
          <div id="followup-new-contact" className="followup-contact-fields" hidden={!adding}>
            <label className="field">نام و نام خانوادگی<input id="followup-contact-name" name="contactName" placeholder="احمد امیری" maxLength={100} /></label>
            <label className="field">سمت<select id="followup-contact-role" name="contactRole"><option value="">انتخاب سمت</option>
              {roles.map((role) => <option key={role} value={role}>{role}</option>)}</select></label>
            <label className="field">شماره تماس<input id="followup-contact-phone" name="contactPhone" type="tel" dir="ltr" maxLength={24} /></label>
          </div>
        </fieldset>
        <div className="followup-grid">
          <label className="field">روش ارتباط<select id="channel" name="channel" required>
            <option value="">انتخاب روش</option>{Object.entries(financeChannels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="field">نتیجه<select id="outcome" required value={result}
            onChange={(event) => { setResult(event.target.value as typeof result); setError(""); }}>
            <option value="">انتخاب نتیجه</option>{Object.entries(financeResults).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="field" id="promise-field" hidden={result !== "promise"}>تاریخ وعده واریز (اجباری)
            <JalaliDatePicker id="promise-date" placeholder="انتخاب تاریخ" required={result === "promise"} value={promiseAt} onChange={(value) => { setPromiseAt(value); setError(""); }} />
          </label>
          <label className="field" id="date-field" hidden={!result}><span id="date-label">پیگیری بعدی {result === "delay" ? "(اجباری)" : "(اختیاری)"}</span>
            <JalaliDatePicker id="next-date" placeholder="انتخاب تاریخ" required={result === "delay"} value={nextAt} onChange={(value) => { setNextAt(value); setError(""); }} />
          </label>
          <label className="field followup-note" id="note-field" hidden={!result}>
            <span id="note-label">{noteLabel} {result === "refused" ? "(اجباری)" : "(اختیاری)"}</span>
            <textarea id="followup-note" name="note" rows={2} maxLength={1000} required={result === "refused"} />
          </label>
        </div>
        <p className="hint error" id="save-error" role="alert" hidden={!error}>{error}</p>
      </div>
      <div className="dialog-actions">
        <button className="btn" type="button" data-close onClick={onClose}>انصراف</button>
        <button className="btn primary" type="submit" disabled={save.isPending}>ذخیره نتیجه</button>
      </div>
    </form>
  </dialog>;
}
