"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { formatPhoneFa, formatToman, toFaDigits } from "@core/formatting";
import { queryKeys } from "@core/query";
import { Icon } from "@components/ui/Icon";
import { LEAD_STAGES } from "../constants/STAGE";
import { invalidateLeads } from "../queries/invalidations";
import { salesLeadActionSchema, type SalesLeadActionInput } from "../schemas/sales-lead-action.schema";
import type { getSalesLeadDialog } from "../services/sales-lead.service";

type Lead = Awaited<ReturnType<typeof getSalesLeadDialog>>;
type Mode = "detail" | "opportunity" | "lost";
const date = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran" });
const time = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });

export function SalesLeadDialog({ id, next, canEdit, canConvert, canQuote, onClose, onFollowup, onMoved }: {
  id: string;
  next: ReactNode;
  canEdit: boolean;
  canConvert: boolean;
  canQuote: boolean;
  onClose: () => void;
  onFollowup: () => void;
  onMoved: (stage: "opp" | "lost") => void;
}) {
  const url = `/api/leads/${encodeURIComponent(id)}/sales-dialog`;
  const [mode, setMode] = useState<Mode>("detail");
  const [error, setError] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const cache = useQueryClient();
  const leadQuery = useQuery({ queryKey: [...queryKeys.leads.all, "sales-dialog", id], queryFn: () => apiFetch<Lead>(url) });
  const save = useMutation({
    mutationFn: (input: SalesLeadActionInput) => apiFetch<{ stage: "opp" | "lost" }>(url, { method: "PATCH", json: input }),
    onSuccess: ({ stage }) => {
      invalidateLeads(cache, id);
      void cache.invalidateQueries({ queryKey: queryKeys.customers.all });
      void cache.invalidateQueries({ queryKey: queryKeys.orders.all });
      onMoved(stage);
    },
    onError: (failure) => setError(failure.message),
  });
  useLayoutEffect(() => { ref.current?.showModal(); }, []);

  const lead = leadQuery.data;
  const name = lead?.name || formatPhoneFa(lead?.phone) || id;
  const title = mode === "opportunity" ? "انتقال به فرصت تجاری" : mode === "lost" ? "ثبت سرنخ از دست رفته" : name;
  const open = (value: Mode) => { setError(""); setMode(value); };
  const close = () => ref.current?.close();

  return <dialog className="lead-action-dialog" id="details" ref={ref} aria-labelledby="dialog-title"
    onClose={onClose} onCancel={(event) => { if (save.isPending) event.preventDefault(); }}>
    <div className="dialog-head"><h2 id="dialog-title">{title}</h2>
      <button className="btn subtle" type="button" data-close aria-label="بستن" onClick={close} disabled={save.isPending}>×</button>
    </div>
    <form key={mode} noValidate onInput={() => setError("")} onSubmit={(event) => {
      event.preventDefault();
      if (mode === "detail" || !lead || save.isPending) return;
      const form = new FormData(event.currentTarget);
      const input = { ...Object.fromEntries(form), action: mode, interest: form.getAll("interest") };
      const parsed = salesLeadActionSchema.safeParse(input);
      if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "ثبت انجام نشد. دوباره تلاش کنید."); return; }
      save.mutate(input as SalesLeadActionInput);
    }}>
      <div className="dialog-body">
        {leadQuery.isPending ? <p className="hint">در حال بارگذاری جزئیات سرنخ…</p> : null}
        {leadQuery.isError ? <p className="error" role="alert">{leadQuery.error.message} <button className="btn subtle"
          type="button" onClick={() => void leadQuery.refetch()}>تلاش دوباره</button></p> : null}
        {lead && mode === "detail" ? <>
          <p className="muted">{LEAD_STAGES.find(({ key }) => key === lead.stage)?.label ?? lead.stage} · {lead.source} · <bdi>{formatPhoneFa(lead.phone)}</bdi></p>
          <p className="lead-next">{next}</p>
          {lead.note && <p>{lead.note}</p>}
          <div className="lead-actions lead-detail-actions">
            {lead.phone && <a className="btn subtle lead-call" href={`tel:${lead.phone}`} aria-label={`تماس با ${name}`}><Icon name="phone" /></a>}
            {canEdit && <button className="btn subtle" type="button" data-follow={id} onClick={onFollowup}>ثبت پیگیری</button>}
            {canConvert && lead.stage === "raw" && <button className="btn subtle" type="button" data-opp={id}
              onClick={() => open("opportunity")}>انتقال به فرصت تجاری</button>}
            {lead.orderId ? <Link className="btn" href={`/orders/${encodeURIComponent(lead.orderId)}`}>مشاهده پیش‌فاکتور</Link>
              : lead.stage === "opp" && canQuote ? <Link className="btn" href={`/orders/new?lead=${encodeURIComponent(id)}`}>ثبت پیش‌فاکتور</Link> : null}
            {canEdit && ["raw", "opp", "pf"].includes(lead.stage) && <button className="btn subtle" type="button" data-lost={id}
              onClick={() => open("lost")}>از دست رفته</button>}
          </div>
          <ol className="history">{lead.history.map((item) => <li key={item.id}>
            <strong>{item.result || (["note", "call"].includes(item.kind) ? "پیگیری" : "گردش سرنخ")}</strong>
            <p className="muted">{date.format(item.at)}، {time.format(item.at)} · {item.author || "—"}</p><p>{item.note}</p>
          </li>)}</ol>
        </> : null}
        {lead && mode === "opportunity" && <OpportunityFields lead={lead} />}
        {lead && mode === "lost" && <>
          <label className="field">دلیل<select name="reason" required defaultValue=""><option value="">انتخاب کنید</option>
            {lead.lostReasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label>
          <label className="field">توضیح<input name="note" maxLength={2048} /></label>
        </>}
        <p className="error hint" data-error role="alert" hidden={!error}>{error}</p>
      </div>
      {mode !== "detail" && <div className="dialog-actions">
        <button className="btn subtle" type="button" data-close onClick={close} disabled={save.isPending}>انصراف</button>
        <button className="btn primary" type="submit" disabled={save.isPending}>{mode === "lost" ? "ثبت" : "ثبت و انتقال"}</button>
      </div>}
    </form>
  </dialog>;
}

function OpportunityFields({ lead }: { lead: Lead }) {
  const roles = [...new Set([...lead.roles, ...(lead.contact?.role ? [lead.contact.role] : [])])];
  const projects = [...new Set([...lead.projects, ...(lead.project ? [lead.project] : [])])];
  return <div className="lead-form-grid">
    <label className="field">نام شخص یا شرکت<input name="name" required defaultValue={lead.name} maxLength={192} /></label>
    <label className="field">نوع مشتری<select name="kind" defaultValue={lead.kind === "company" ? "company" : "person"}>
      <option value="person">شخص</option><option value="company">شرکت / مجموعه</option></select></label>
    <label className="field">مخاطب اصلی<input name="contact" required defaultValue={lead.contact?.name} maxLength={192} /></label>
    <label className="field">سمت مخاطب<select name="role" required defaultValue={lead.contact?.role ?? ""}>
      <option value="">انتخاب کنید</option>{roles.map((role) => <option key={role}>{role}</option>)}</select></label>
    <label className="field">شهر<input name="city" defaultValue={lead.city} maxLength={160} /></label>
    <label className="field">نوع پروژه<select name="project" defaultValue={lead.project}><option value="" />
      {projects.map((project) => <option key={project}>{project}</option>)}</select></label>
    <label className="field">محصول موردنظر<select name="interest" multiple size={3}>
      {lead.products.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    <label className="field">متراژ تقریبی<input name="area" inputMode="decimal" defaultValue={lead.area || ""} maxLength={32} /></label>
    <label className="field">ارزش تخمینی (تومان)<input name="value" inputMode="numeric"
      defaultValue={lead.amount ? toFaDigits(formatToman(lead.amount)) : ""} maxLength={32} /></label>
    <label className="field">احتمال خرید<select name="prob" defaultValue={lead.probability || 50}>
      {[10, 30, 50, 70, 90].map((probability) => <option key={probability} value={probability}>{toFaDigits(probability)}٪</option>)}
    </select></label>
  </div>;
}
