/**
 * BuyFinanceDialog — تأیید مالی خرید `ok → fin` با ثبت چک‌های صادره
 * (PHASE_06 §۷ / app/buy.js:231).
 *
 * چک‌ها با وضعیت `issued` ثبت می‌شوند. بردن بدون چک مجاز است (خرید
 * نقدی/پرداخت در محل). جمع مبالغ چک‌ها نباید از مبلغ کل خرید بیشتر
 * باشد (PHASE_06 §۱۲ — بررسی در سرویس).
 */
"use client";

import { useState } from "react";
import { Button, Dialog, MoneyInput } from "@components/ui";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { toFaDigits, formatToman, parseTomanInputToRial } from "@core/formatting";
import { instantToJalaliIso } from "@core/calendar";
import { BANKS } from "@modules/orders/constants";
import { invoiceAmount } from "@modules/orders/lib/invoiceDisplay";
import { useFinanceBuyMutation, useReturnBuyMutation } from "../hooks/useBuyMutations";
import type { BuyDetail, BuyDetailNoMoney } from "../types/buy.types";

/** پیش‌نویس یک چک صادره. */
type ChequeDraft = {
  key: string;
  amount: string;
  due: string;
  sayad: string;
  /** بانک صادرکننده چک (Demo: app/buy.js:231 — bank) */
  bank: string;
};

type PaymentDraft = {
  key: string;
  planIndex?: number;
  kind: "cash" | "transfer";
  amount: string;
  date: string;
  bank: string;
  reference: string;
};

let chequeSeq = 0;
function nextKey(): string {
  chequeSeq += 1;
  return `chq-${chequeSeq}`;
}

export type BuyFinanceDialogProps = {
  open: boolean;
  onClose: () => void;
  buy: BuyDetail | BuyDetailNoMoney;
};

export function BuyFinanceDialog({ open, onClose, buy }: BuyFinanceDialogProps) {
  const me = useMeQuery();
  const canSeeMoney = new Set(me.data?.permissions ?? []).has("money.view");
  const financeMutation = useFinanceBuyMutation();
  const returnMutation = useReturnBuyMutation();
  const plan = "paymentPlan" in buy ? buy.paymentPlan : undefined;
  const planned = Boolean(plan?.length);

  // والد دیالوگ را فقط هنگام باز بودن mount می‌کند، پس مقداردهی اولیه
  // state همان reset در هر بار open است (جای useEffect — React Docs).
  const [cheques, setCheques] = useState<ChequeDraft[]>(() => [
    { key: nextKey(), amount: "", due: "", sayad: "", bank: "" },
  ]);
  const [payments, setPayments] = useState<PaymentDraft[]>(() => plan?.flatMap((term, planIndex) => term.kind === "cash"
    ? [{ key: `cash-${planIndex}`, planIndex, kind: "cash", amount: "", date: "", bank: "", reference: "" }]
    : []) ?? []);
  const [returnReason, setReturnReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const addRow = (): void => {
    setCheques((prev) => [...prev, { key: nextKey(), amount: "", due: "", sayad: "", bank: "" }]);
  };

  const removeRow = (key: string): void => {
    setCheques((prev) => prev.filter((row) => row.key !== key));
  };

  const updateRow = (key: string, patch: Partial<ChequeDraft>): void => {
    setCheques((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFormError(null);

    const valid = cheques.filter(
      (row) => row.amount.trim().length > 0 && row.due.trim().length > 0,
    );
    const actualPayments = payments.flatMap((row) => {
      if (!row.amount.trim()) return [];
      const amount = parseTomanInputToRial(row.amount);
      if (planned && amount === 0) return [];
      return [{ kind: row.kind, ...(row.planIndex === undefined ? {} : { planIndex: row.planIndex }), amount,
        date: planned ? instantToJalaliIso(Date.now()) : row.date.trim(), bank: row.bank.trim(), reference: row.reference.trim(), note: "" }];
    });
    if (planned && actualPayments.some((payment) => !payment.reference)) {
      setFormError("مبلغ واریز باید در محدودهٔ مانده باشد و برای مبلغ مثبت، شماره پیگیری لازم است.");
      return;
    }
    const payload = {
      rev: buy.rev,
      ...(actualPayments.length ? { payments: actualPayments } : {}),
      cheques:
        valid.length > 0
          ? valid.map((row) => ({
              amount: parseTomanInputToRial(row.amount),
              due: row.due.trim(),
              sayad: row.sayad.trim().length > 0 ? row.sayad.trim() : undefined,
              bank: row.bank,
            }))
          : undefined,
    };

    financeMutation.mutate(
      { id: buy.id, data: payload },
      {
        onSuccess: () => onClose(),
        onError: (err) => setFormError(err.message),
      },
    );
  };

  const handleReturn = (): void => {
    setFormError(null);
    if (!returnReason.trim()) {
      setFormError("دلیل برگشت به مدیریت را وارد کنید.");
      return;
    }
    returnMutation.mutate(
      { id: buy.id, data: { rev: buy.rev, reason: returnReason.trim() } },
      { onSuccess: onClose, onError: (err) => setFormError(err.message) },
    );
  };

  const total = "calc" in buy ? buy.calc.total : 0;

  return (
    <Dialog
      open={open}
      size="lg"
      title={`تأیید مالی خرید ${toFaDigits(buy.id)}`}
      description={planned ? undefined : "چک‌های صادره با وضعیت «صادر شده» ثبت می‌شوند. بدون چک هم قابل تأیید است."}
      onClose={onClose}
    >
      <form id={planned ? "buy-finance-approve" : undefined} className="stack gap-4" onSubmit={handleSubmit}>
        {canSeeMoney ? (
          <p className="text-muted" dir="ltr">
            مبلغ کل خرید: {formatToman(total)} تومان
          </p>
        ) : null}

        {planned ? <>
          <p className="hint">فقط واریز انجام‌شده را با شمارهٔ پیگیری وارد کنید. پرداخت‌های بعدی در برنامهٔ خرید باقی می‌مانند.</p>
          {payments.map((row) => <div className="filters" key={row.key}>
            <label>مبلغ واریزشده از {invoiceAmount(plan?.[row.planIndex!]?.amount ?? 0)} تومان
              <MoneyInput data-cash-index={row.planIndex} value={row.amount} onChange={(amount) =>
                setPayments((items) => items.map((item) => item.key === row.key ? { ...item, amount } : item))} />
            </label>
            <label>شمارهٔ پیگیری واریز<input className="input" data-cash-reference={row.planIndex} value={row.reference}
              onChange={(event) => setPayments((items) => items.map((item) => item.key === row.key ? { ...item, reference: event.target.value } : item))} />
            </label>
          </div>)}
        </> : <><div>
          <div className="page-head">
            <h2 className="h3">پرداخت نقدی یا حواله</h2>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPayments((rows) => [...rows, {
                key: `pay-${nextKey()}`,
                kind: "transfer",
                amount: "",
                date: instantToJalaliIso(Date.now()),
                bank: "",
                reference: "",
              }])}
            >
              افزودن پرداخت
            </Button>
          </div>
          <div className="stack gap-2">
            {payments.map((row) => (
              <div key={row.key} className="flex flex-wrap gap-2 items-end">
                <select className="select grow" value={row.kind} aria-label="نوع پرداخت" onChange={(event) => setPayments((rows) => rows.map((item) => item.key === row.key ? { ...item, kind: event.target.value as PaymentDraft["kind"] } : item))}>
                  <option value="cash">نقدی</option>
                  <option value="transfer">حواله بانکی</option>
                </select>
                <MoneyInput className="grow" value={row.amount} aria-label="مبلغ پرداخت" placeholder="مبلغ (تومان)" onChange={(amount) => setPayments((rows) => rows.map((item) => item.key === row.key ? { ...item, amount } : item))} />
                <input className="input grow" dir="ltr" value={row.date} aria-label="تاریخ پرداخت" placeholder="YYYY/MM/DD" onChange={(event) => setPayments((rows) => rows.map((item) => item.key === row.key ? { ...item, date: event.target.value } : item))} />
                <select className="select grow" value={row.bank} aria-label="بانک پرداخت" onChange={(event) => setPayments((rows) => rows.map((item) => item.key === row.key ? { ...item, bank: event.target.value } : item))}>
                  <option value="">— بانک/صندوق —</option>
                  {BANKS.map((bank) => <option key={bank} value={bank}>{bank}</option>)}
                </select>
                <input className="input grow" value={row.reference} aria-label="شماره حساب یا پیگیری" placeholder="حساب/شماره پیگیری" onChange={(event) => setPayments((rows) => rows.map((item) => item.key === row.key ? { ...item, reference: event.target.value } : item))} />
                <Button type="button" size="sm" variant="danger" onClick={() => setPayments((rows) => rows.filter((item) => item.key !== row.key))}>حذف</Button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="page-head">
            <h2 className="h3">چک‌های صادره</h2>
            <Button type="button" size="sm" variant="ghost" onClick={addRow}>
              افزودن چک
            </Button>
          </div>

          <div className="stack gap-2">
            {cheques.map((row) => (
              <div key={row.key} className="flex flex-wrap gap-2 items-end" data-cheque-row>
                {canSeeMoney ? (
                  <MoneyInput
                    id={`chq-amt-${row.key}`}
                    value={row.amount}
                    onChange={(amount) => updateRow(row.key, { amount })}
                    aria-label="مبلغ چک به تومان"
                    placeholder="مبلغ (تومان)"
                    className="grow"
                  />
                ) : null}
                <div className="field grow">
                  <label className="sr-only" htmlFor={`chq-due-${row.key}`}>
                    سررسید
                  </label>
                  <input
                    id={`chq-due-${row.key}`}
                    className="input"
                    type="text"
                    dir="ltr"
                    value={row.due}
                    onChange={(e) => updateRow(row.key, { due: e.target.value })}
                    aria-label="سررسید به فرمت YYYY/MM/DD"
                    placeholder="YYYY/MM/DD"
                  />
                </div>
                <div className="field grow">
                  <label className="sr-only" htmlFor={`chq-sayad-${row.key}`}>
                    شماره صیادی
                  </label>
                  <input
                    id={`chq-sayad-${row.key}`}
                    className="input"
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    value={row.sayad}
                    onChange={(e) => updateRow(row.key, { sayad: e.target.value })}
                    aria-label="شماره صیادی"
                    placeholder="صیادی"
                  />
                </div>
                <div className="field grow">
                  <label className="sr-only" htmlFor={`chq-bank-${row.key}`}>
                    بانک
                  </label>
                  <select
                    id={`chq-bank-${row.key}`}
                    className="select"
                    value={row.bank}
                    onChange={(e) => updateRow(row.key, { bank: e.target.value })}
                    aria-label="بانک صادرکننده چک"
                  >
                    <option value="">— بانک —</option>
                    {BANKS.map((b: string) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => removeRow(row.key)}
                  aria-label="حذف چک"
                >
                  حذف
                </Button>
              </div>
            ))}
          </div>
        </div>

        </>}
        {formError ? <p className="field-error" role="alert">{formError}</p> : null}

        {!planned && <div className="field">
          <label className="field-label" htmlFor="buy-return-reason">دلیل برگشت به مدیریت</label>
          <textarea id="buy-return-reason" className="input" rows={2} value={returnReason} onChange={(event) => setReturnReason(event.target.value)} placeholder="در صورت نیاز به اصلاح، دلیل را بنویسید." />
        </div>}

        <div className="toolbar" aria-label="عملیات تأیید مالی">
          <Button type="submit" isLoading={financeMutation.isPending}>
            {planned ? "تأیید مالی خرید" : "تأیید مالی"}
          </Button>
          {!planned && <Button type="button" variant="danger" isLoading={returnMutation.isPending} onClick={handleReturn}>
            برگشت به مدیریت
          </Button>}
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={financeMutation.isPending}
          >
            انصراف
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
