"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { toFaDigits } from "@core/formatting";
import { faErrorMap } from "@core/validation";
import { Icon } from "@components/ui/Icon";
import { useToast } from "@components/feedback";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { useUpdateChequeMutation } from "../hooks/useOrderMutations";
import { isIncompleteCheque } from "../lib/cheque";
import { invoiceAmount } from "../lib/invoiceDisplay";
import { updateChequeSchema, type UpdateChequeInput } from "../schemas/order.schema";
import type { ChequeRow, OrderDetail } from "../types/order.types";
import { PAYMENT_KIND_LABELS } from "../constants";
import { AgreementChequeFields } from "./CustomerAgreement";

type Completion = NonNullable<UpdateChequeInput["completion"]>;
const statusLabels = { hand: "نزد صندوق", bank: "خوابانده به حساب", clear: "وصول شد", bounce: "برگشت خورد" };

export function OrderReceipts({ order, canComplete }: { order: OrderDetail; canComplete: boolean }) {
  const [selected, setSelected] = useState<ChequeRow | null>(null);
  const path = selected ? `/api/orders/${encodeURIComponent(order.id)}/cheques/${encodeURIComponent(selected.id)}` : "";
  const query = useQuery({ queryKey: ["cheque-completion", path], queryFn: () => apiFetch<Completion>(path), enabled: Boolean(selected) });
  const receipts = order.payments.filter((row) => !row.void);
  const credits = order.agreedCreditReceipts ?? [];
  if (!receipts.length && !order.cheques.length && !credits.length) return null;
  return <section className="card os-sec order-receipts">
    <h2 className="h3"><Icon name="coins" size="icon-sm" /> دریافت‌ها</h2>
    <div className="table-wrap"><table className="tbl"><thead><tr>{["نوع", "مبلغ", "تاریخ / سررسید", "جزئیات", "وضعیت"].map((label) =>
      <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
      {receipts.map((row) => <tr key={row.id}><td>{PAYMENT_KIND_LABELS.cash}</td><td><b>{invoiceAmount(row.amount)}</b></td>
        <td>{toFaDigits(row.date)}</td><td>{row.note || "—"}</td><td><span className="chip green">دریافت شد</span></td></tr>)}
      {order.cheques.map((row, index) => {
        const incomplete = isIncompleteCheque(row);
        return <tr key={row.id}><td>{PAYMENT_KIND_LABELS.cheque}</td><td><b>{invoiceAmount(row.amount)}</b></td>
          <td>{toFaDigits(row.due)}</td><td>{row.sayad ? <><bdi className="ltr">{toFaDigits(row.sayad)}</bdi> · {row.bank}</>
            : <span className="orange-t">اطلاعات چک ناقص</span>}</td>
          <td>{incomplete && canComplete
            ? <button type="button" className="btn btn-sm btn-primary" data-chqfix={index} onClick={() => setSelected(row)}>تکمیل اطلاعات چک</button>
            : <span className={`chip ${incomplete ? "orange" : row.status === "clear" ? "green" : row.status === "bounce" ? "red" : "blue"}`}>
              {incomplete ? "ناقص" : statusLabels[row.status]}</span>}</td></tr>;
      })}
      {credits.map((row, index) => <tr key={`credit-${index}`}><td>{PAYMENT_KIND_LABELS.credit}</td><td><b>{invoiceAmount(row.amount)}</b></td>
        <td>{toFaDigits(row.due)}</td><td>تسویه بعدی</td><td><span className="chip orange">مانده</span></td></tr>)}
    </tbody></table></div>
    {selected && <ChequeCompletionDialog key={selected.id} amount={selected.amount} orderId={order.id} chequeId={selected.id}
      initial={query.isFetching ? undefined : query.data} loadError={query.error?.message} close={() => setSelected(null)} />}
  </section>;
}

function ChequeCompletionDialog({ amount, orderId, chequeId, initial, loadError, close }: {
  amount: number; orderId: string; chequeId: string; initial?: Completion; loadError?: string; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="modal dlg-wide cheque-completion-dialog" ref={dialog} aria-labelledby="br-dlg-t"
    onClick={(event) => { if (event.target === event.currentTarget) close(); }} onClose={close}>
    <header className="modal-h"><h2 id="br-dlg-t"><Icon name="card" /> تکمیل اطلاعات چک — {invoiceAmount(amount)} تومان</h2>
      <button type="button" className="icon-btn" data-x aria-label="بستن" onClick={close}><Icon name="x" /></button>
    </header>
    {initial ? <ChequeCompletionForm orderId={orderId} chequeId={chequeId} initial={initial} close={close} />
      : <div className="modal-b">{loadError ? <p className="field-error" role="alert">{loadError}</p> : "در حال بارگذاری اطلاعات چک…"}</div>}
  </dialog>;
}

function ChequeCompletionForm({ orderId, chequeId, initial, close }: { orderId: string; chequeId: string; initial: Completion; close: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const mutation = useUpdateChequeMutation();
  const toast = useToast();
  return <form className="customer-agreement cheque-completion" noValidate onSubmit={(event) => {
    event.preventDefault();
    setError("");
    const parsed = updateChequeSchema.safeParse({ completion: draft }, { error: faErrorMap as never });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "اطلاعات چک را بررسی کنید.");
    mutation.mutate({ id: orderId, cid: chequeId, data: parsed.data }, {
      onSuccess: () => { toast.push("ذخیره شد", "success"); close(); }, onError: (failure) => setError(failure.message),
    });
  }}>
    <div className="modal-b">
      <AgreementChequeFields cheque={draft.details} date={draft.due} index={0} onChange={(details) => { setError(""); setDraft({ ...draft, details }); }} />
      <label className="field"><span>سررسید</span><JalaliDatePicker id="cf-d" value={draft.due} required onChange={(due) => { setError(""); setDraft({ ...draft, due }); }} /></label>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
    <div className="modal-f"><button type="button" className="btn" data-x onClick={close}>انصراف</button>
      <button type="submit" className="btn btn-primary" id="br-dlg-ok" disabled={mutation.isPending}>ذخیره</button></div>
  </form>;
}
