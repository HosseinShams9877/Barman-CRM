"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, DataTable, Dialog } from "@components/ui";
import { JalaliDateInput } from "@components/shared";
import { ErrorState, LoadingState } from "@components/feedback";
import { apiFetch } from "@core/api";
import { instantToJalaliIso } from "@core/calendar";
import { formatToman, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import { financeChannels, financeResults, type FinanceFollowupInput } from "../schemas/followup.schema";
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

export function SalesFinanceFollowups() {
  const query = useQuery({ queryKey: key, queryFn: () => apiFetch<{ items: PanelDueRow[] }>(basePath) });
  const [selected, setSelected] = useState<PanelDueRow | null>(null);
  const rows = [...(query.data?.items ?? [])].sort((a, b) => Number(Boolean(a.latest)) - Number(Boolean(b.latest)));
  return <section className="card desk-receivables">
    <div className="desk-section-head"><h2 className="h3">سررسیدهای امروز</h2><span>{toFaDigits(rows.length)} سررسید</span></div>
    {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} /> : !rows.length
      ? <p className="hint">برای امروز سررسید بازی ندارید</p>
      : <DataTable caption="سررسیدهای امروز" rows={rows} rowKey={(row) => row.id} columns={[
        { key: "customer", header: "مشتری", render: (row) => row.account },
        { key: "ref", header: "شماره فاکتور", render: (row) => <bdi>{row.reference}</bdi> },
        { key: "amount", header: "مانده سررسید", render: (row) => row.amount === undefined ? "—" : formatToman(row.amount) },
        { key: "latest", header: "آخرین پیگیری", render: resultLabel },
        { key: "action", header: "اقدام", render: (row) => <div className="toolbar">
          {row.phone ? <a className="btn btn-sm" href={"tel:" + row.phone.replace(/[^+\d]/g, "")}>تماس</a> : null}
          <Button variant="ghost" size="sm" onClick={() => setSelected(row)}>ثبت نتیجه</Button>
        </div> },
      ]} />}
    {selected ? <FinanceFollowupDialog row={selected} edit onClose={() => setSelected(null)} /> : null}
  </section>;
}

export function FinanceFollowupDialog({ row, edit = false, onClose }: { row: PanelDueRow; edit?: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const params = new URLSearchParams({ orderId: row.orderId, receivableId: row.id });
  const query = useQuery({ queryKey: [...key, row.orderId, row.id], enabled: !edit,
    queryFn: () => apiFetch<{ items: FinanceFollowupRow[] }>(basePath + "?" + params),
  });
  const [channel, setChannel] = useState("");
  const [result, setResult] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [promiseAt, setPromiseAt] = useState("");
  const [nextAt, setNextAt] = useState("");
  const save = useMutation({
    mutationFn: (input: FinanceFollowupInput) => apiFetch(basePath, { method: "POST", json: input }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all }); onClose(); },
  });
  return <Dialog open size="lg" title={edit ? "ثبت نتیجه ارتباط" : "سوابق پیگیری مالی"} onClose={onClose}>
    <div className="stack gap-3">
      <p><strong>{row.account}</strong> · فاکتور <bdi>{row.reference}</bdi> · {toFaDigits(row.due)}
        {row.amount === undefined ? null : <> · {formatToman(row.amount)} تومان</>}</p>
      {edit ? <form className="stack gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (!channel || !result) return;
        save.mutate({ orderId: row.orderId, receivableId: row.id, contact, channel: channel as FinanceFollowupInput["channel"],
          result: result as FinanceFollowupInput["result"], note, ...(promiseAt ? { promiseAt } : {}), ...(nextAt ? { nextAt } : {}) });
      }}>
        <fieldset><legend>با چه کسی ارتباط داشتید؟</legend><label className="field">مخاطب پرونده
          <input className="input" list="receivable-contact" value={contact} maxLength={120} onChange={(event) => setContact(event.target.value)} />
        </label><datalist id="receivable-contact">{row.contacts.map((name, index) => <option key={index} value={name} />)}</datalist></fieldset>
        <div className="toolbar">
          <label className="field">روش ارتباط<select className="select" required value={channel} onChange={(event) => setChannel(event.target.value)}>
            <option value="">انتخاب روش</option>{Object.entries(financeChannels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="field">نتیجه<select className="select" required value={result} onChange={(event) => { setResult(event.target.value); setPromiseAt(""); }}>
            <option value="">انتخاب نتیجه</option>{Object.entries(financeResults).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        {result === "promise" ? <JalaliDateInput label="تاریخ وعده واریز" required value={promiseAt} onChange={setPromiseAt} /> : null}
        {result ? <><JalaliDateInput label="تاریخ پیگیری بعدی" required={result === "delay"} value={nextAt} onChange={setNextAt} />
          <label className="field">توضیح<textarea className="textarea" maxLength={1000} required={result === "refused"} value={note} onChange={(event) => setNote(event.target.value)} /></label>
        </> : null}
        {save.isError ? <p className="field-error" role="alert">{save.error.message}</p> : null}
        <div className="toolbar"><Button type="submit" isLoading={save.isPending}>ذخیره نتیجه</Button><Button variant="ghost" onClick={onClose}>انصراف</Button></div>
      </form> : <>
        <p>{resultLabel(row)} · {nextFinanceAction(row)}</p>
        {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState message={query.error.message} />
          : !(query.data?.items.length) ? <p className="hint">هنوز نتیجه‌ای برای این سررسید ثبت نشده است.</p>
          : <ol className="stack gap-3">{query.data.items.map((entry) => <li className="card stack gap-2" key={entry.id}>
            <b>{financeResults[entry.result as keyof typeof financeResults] ?? entry.result}</b>
            <span>{entry.actor} · {toFaDigits(instantToJalaliIso(entry.at))} · {financeChannels[entry.channel as keyof typeof financeChannels] ?? entry.channel}</span>
            {entry.contact ? <span>{entry.contact}</span> : null}
            {entry.note ? <p>{entry.note}</p> : null}
            <span>{nextFinanceAction({ latest: entry })}</span>
          </li>)}</ol>}
      </>}
    </div>
  </Dialog>;
}
