"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { ApiError } from "@core/errors";
import { queryKeys } from "@core/query";
import { faErrorMap } from "@core/validation";
import { useToast } from "@components/feedback";
import { Icon } from "@components/ui/Icon";
import { quoteCustomerSchema, type QuoteCustomer, type QuoteCustomerInput, type QuoteCustomerOptions } from "../schemas/quote-customer.schema";

const endpoint = "/api/orders/quote-customer";
const initial = { name: "", kind: "person", phone: "", source: "ارتباط مدیر", contact: "", role: "مالک / کارفرما", city: "" } as const;

export function QuoteCustomerDialog({ line, orderId, onClose, onCreated }: {
  line: "prod" | "agency"; orderId?: string; onClose: () => void; onCreated: (customer: QuoteCustomer) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const toast = useToast();
  const queries = useQueryClient();
  const [draft, setDraft] = useState<Pick<QuoteCustomerInput, keyof typeof initial>>(initial);
  const [error, setError] = useState("");
  const options = useQuery({ queryKey: ["quote-customer-options"], queryFn: () => apiFetch<QuoteCustomerOptions>(endpoint) });
  const save = useMutation<QuoteCustomer, ApiError, QuoteCustomerInput>({
    mutationFn: (json) => apiFetch(endpoint, { method: "POST", json }),
    onSuccess: (customer) => {
      void queries.invalidateQueries({ queryKey: queryKeys.customers.all });
      void queries.invalidateQueries({ queryKey: queryKeys.leads.all });
      toast.push("مشتری ثبت شد", "success");
      onCreated(customer);
    },
    onError: (failure) => setError(failure.message),
  });
  useEffect(() => { dialog.current?.showModal(); }, []);
  const source = options.data?.sources.includes(draft.source) ? draft.source : options.data?.sources[0] ?? "";
  const role = options.data?.roles.includes(draft.role) ? draft.role : options.data?.roles[0] ?? "";
  const set = <Field extends keyof typeof draft>(key: Field, value: (typeof draft)[Field]) => {
    setDraft({ ...draft, [key]: value });
    setError("");
  };

  return <dialog className="modal quote-customer-dialog" ref={dialog} aria-labelledby="quote-customer-title"
    onClick={(event) => { if (event.target === event.currentTarget && !save.isPending) onClose(); }}
    onCancel={(event) => { event.stopPropagation(); event.preventDefault(); if (!save.isPending) onClose(); }}>
    <form onSubmit={(event) => {
      event.preventDefault();
      setError("");
      const parsed = quoteCustomerSchema.safeParse({ ...draft, source, role, line, orderId }, { error: faErrorMap as never });
      if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "اطلاعات مشتری را بررسی کنید.");
      save.mutate(parsed.data);
    }} noValidate>
      <header className="modal-h"><h2 id="quote-customer-title"><Icon name="user" /> مشتری تازه</h2>
        <button type="button" className="icon-btn" data-x aria-label="بستن" onClick={onClose} disabled={save.isPending}><Icon name="x" /></button>
      </header>
      <div className="modal-b">
        <p className="hint">برای سفارش‌هایی که از سرنخ نیامده‌اند (مثلاً از ارتباط مدیر). شماره تکراری پذیرفته نمی‌شود.</p>
        <div className="grid2">
          <label className="field"><span>نام شخص یا شرکت *</span><input className="input" id="nc-n" autoFocus value={draft.name} onChange={(e) => set("name", e.target.value)} /></label>
          <label className="field"><span>نوع</span><select className="select" id="nc-k" value={draft.kind} onChange={(e) => set("kind", e.target.value as QuoteCustomerInput["kind"])}>
            <option value="person">شخص</option><option value="company">شرکت / مجموعه</option>
          </select></label>
          <label className="field"><span>شماره *</span><input className="input ltr" id="nc-p" dir="ltr" inputMode="tel" value={draft.phone} onChange={(e) => set("phone", e.target.value)} /></label>
          <label className="field"><span>از کجا آمده؟ *</span><select className="select" id="nc-s" value={source} onChange={(e) => set("source", e.target.value)}>
            {options.data?.sources.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label className="field"><span>نام مخاطب</span><input className="input" id="nc-c" value={draft.contact} onChange={(e) => set("contact", e.target.value)} /></label>
          <label className="field"><span>سمت</span><select className="select" id="nc-r" value={role} onChange={(e) => set("role", e.target.value)}>
            {options.data?.roles.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label className="field"><span>شهر</span><input className="input" id="nc-city" value={draft.city} onChange={(e) => set("city", e.target.value)} /></label>
        </div>
        {(error || options.isError) && <p className="field-error" role="alert">{error || options.error?.message}</p>}
      </div>
      <div className="modal-f"><button type="button" className="btn" data-x onClick={onClose} disabled={save.isPending}>انصراف</button>
        <button type="submit" className="btn btn-primary" id="br-dlg-ok" disabled={!options.data || save.isPending}>ثبت مشتری</button>
      </div>
    </form>
  </dialog>;
}
