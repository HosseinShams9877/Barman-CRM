"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icon } from "@components/ui/Icon";
import { Dialog } from "@components/ui";
import { useToast } from "@components/feedback";
import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { addDays, formatJalaliIso, instantToJalali, instantToJalaliIso } from "@core/calendar";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { LOST_REASONS } from "@modules/leads/constants/lists";
import { AGREED_HOW, BANKS, PAYMENT_KIND_LABELS, type AgreedHowKey } from "../constants";
import { useStageActionMutation } from "../hooks/useOrderMutations";
import { agreementDifferences } from "../lib/customerAgreement";
import { invoiceAmount } from "../lib/invoiceDisplay";
import { agreementChequeSchema, stageActionSchema, type AgreementCheque, type AgreementReceipt, type StageAction } from "../schemas/order.schema";
import type { OrderDetail, OrderDetailNoMoney, PlanRow } from "../types/order.types";
import "@/styles/globalCss/customer-agreement.css";

type Kind = PlanRow["kind"];
type Receipt = { key: string; id?: string; kind: Kind; amount: number; date: string; ref: string; cheque: AgreementCheque };

const receiptLabel: Record<Kind, string> = { cash: "واریز نقدی / کارت‌به‌کارت", cheque: "چک صیادی", credit: "مانده (بعداً)" };
const addLabel: Record<Kind, string> = { cash: "واریز", cheque: "چک", credit: "مانده بعداً" };
const kinds: Kind[] = ["cash", "cheque", "credit"];

const dateAfter = (days: number) => formatJalaliIso(addDays(instantToJalali(Date.now()), days));

function initialReceipts(order: OrderDetail, terms: PlanRow[], recordedOnly: boolean): Receipt[] {
  const cheque = agreementChequeSchema.parse({ payee: order.agreementPayee });
  const live: Receipt[] = [
    ...order.payments.filter((row) => !row.void && row.amount > 0).map((row): Receipt => ({
      key: row.id, id: row.id, kind: "cash", amount: row.amount, date: row.date, ref: row.note, cheque,
    })),
    ...order.cheques.map((row): Receipt => ({ key: row.id, id: row.id, kind: "cheque", amount: row.amount,
      date: row.due, ref: "", cheque: { ...cheque, sayad: row.sayad, bank: row.bank, owner: row.owner } })),
  ];
  return live.length || recordedOnly ? live : terms.map((row, index) => ({
    key: `term-${index}`, kind: row.kind, amount: row.amount,
    date: row.kind === "cash" ? instantToJalaliIso(Date.now()) : row.due || dateAfter(0), ref: "", cheque,
  }));
}

function AgreementBox({ number, title, children, decision }: { number: number; title: string; children: ReactNode; decision?: boolean }) {
  return <section className={decision ? "rv-box rv-dec" : "rv-box"}>
    <h4><i>{toFaDigits(number)}</i>{title}</h4>{children}
  </section>;
}

const chequeFields = [
  ["sayad", "شماره صیادی (۱۶ رقم)"], ["serial", "سری / سریال"], ["bank", "بانک"], ["branch", "شعبه"],
  ["owner", "صادرکننده (صاحب حساب)"], ["nid", "کد / شناسه ملی صادرکننده"], ["acc", "شماره حساب / شبا"], ["payee", "در وجه"],
] as const;

export function AgreementChequeFields({ cheque, date, index, onChange }: {
  cheque: AgreementCheque; date: string; index: number; onChange: (value: AgreementCheque) => void;
}) {
  const complete = cheque.sayad.length === 16 && cheque.bank && cheque.owner && date;
  return <div className="os-chq">
    <div className="grid4">{chequeFields.map(([name, label]) => {
      const digits = name === "sayad" || name === "nid";
      const ltr = digits || name === "serial" || name === "acc";
      const update = (value: string) => onChange({ ...cheque, [name]: digits ? toEnDigits(value).replace(/\D/g, "").slice(0, name === "sayad" ? 16 : 11) : value });
      return <label className="field" key={name}><span>{label}</span>{name === "bank"
        ? <select className="select" data-rc={index} data-c={name} value={cheque.bank} onChange={(event) => update(event.target.value)}>
          <option value="">انتخاب بانک</option>{BANKS.map((bank) => <option key={bank}>{bank}</option>)}
        </select>
        : <input className={ltr ? "input ltr" : "input"} dir={ltr ? "ltr" : undefined} data-rc={index} data-c={name}
          placeholder={name === "sayad" ? "۱۶ رقم" : undefined} inputMode={digits ? "numeric" : undefined}
          value={cheque[name]} onChange={(event) => update(event.target.value)} />}</label>;
    })}</div>
    <small className={complete ? "green-t" : "orange-t"}><Icon name={complete ? "checkCircle" : "alert"} size="icon-sm" /> {complete
      ? "اطلاعات چک کامل است"
      : "اطلاعات این چک کامل نیست؛ اگر الان ندارید، بعداً در «چک‌های ناقص» تکمیل می‌شود."}</small>
  </div>;
}

export function CustomerAgreement({ order, terms, requiresVerification, onConfirmed }: {
  order: OrderDetail;
  terms: PlanRow[];
  requiresVerification?: boolean;
  onConfirmed?: (order: OrderDetail | OrderDetailNoMoney) => void;
}) {
  const mutation = useStageActionMutation();
  const toast = useToast();
  const sequence = useRef(0);
  const [version, setVersion] = useState(order.updatedAt);
  const [receiptVersion] = useState(order.agreementReceiptVersion);
  const [rows, setRows] = useState(() => initialReceipts(order, terms, Boolean(requiresVerification)));
  const [how, setHow] = useState<AgreedHowKey | "">(() => AGREED_HOW.find(({ key }) => key === order.agreed?.how)?.key ?? "");
  const [note, setNote] = useState(order.agreed?.note ?? "");
  const [agreed, setAgreed] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const total = order.agreementTotal ?? order.calc.total;
  const { cash, cheque, credit, checkCount, remaining, differences } = agreementDifferences(terms, rows, total);

  const newReceipt = (kind: Kind, amount = 0): Receipt => ({
    key: `new-${++sequence.current}`, kind, amount, date: dateAfter(kind === "cash" ? 0 : 30), ref: "",
    cheque: agreementChequeSchema.parse({ payee: order.agreementPayee }),
  });
  const edit = (key: string, patch: Partial<Receipt>) => setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));
  const send = (input: unknown, message: string) => {
    setError("");
    const parsed = stageActionSchema.safeParse(input);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "اطلاعات را بررسی کنید.");
    const action: StageAction = parsed.data;
    mutation.mutate({ id: order.id, data: action }, {
      onSuccess: (updated) => {
        setVersion(updated.updatedAt);
        setReject(false);
        if (action.action === "finalize" && onConfirmed) onConfirmed(updated);
        else toast.push(message, "success");
      },
      onError: (failure) => setError(failure.message),
    });
  };
  const confirm = () => {
    if (requiresVerification && !verified) return setError("تطبیق اطلاعات با دریافت‌های واقعی را تأیید کنید");
    if (!how) return setError("بگویید مشتری چطور تأیید کرد");
    if (differences.length && !agreed) return setError("تیک «تغییرات با مشتری توافق شد» را بزنید");
    const receipts = rows.filter((row) => row.amount > 0).map((row): AgreementReceipt => {
      const base = { amount: row.amount, date: row.date };
      if (row.kind === "cash") return { ...base, kind: row.kind, id: row.id, ref: row.ref };
      if (row.kind === "cheque") return { ...base, kind: row.kind, id: row.id, cheque: row.cheque };
      return { ...base, kind: row.kind };
    });
    send({ action: "finalize", agreementVersion: version, receiptVersion, agreedHow: how, agreedNote: note, changesAgreed: agreed,
      ...(requiresVerification ? { financeReview: true, verified } : {}), receipts }, "مشتری تأیید کرد و سفارش قطعی شد");
  };

  return <div className="rv customer-agreement">
    <AgreementBox number={1} title="قرار چه بود؟ (شرایط پیش‌فاکتور)">
      {terms.length ? <>
        <div className="pf-bar" aria-hidden="true">{terms.map((row, index) =>
          <i key={index} className={`k-${row.kind}`} style={{ width: `${Math.max(2, row.amount / (total || 1) * 100)}%` }} />)}</div>
        <ul className="rv-plan">{terms.map((row, index) => <li key={index}>
          <span className={`pf-k k-${row.kind}`}>{toFaDigits(index + 1)}</span>
          <span>{PAYMENT_KIND_LABELS[row.kind]}<small>{row.due ? toFaDigits(row.due) : "هنگام تأیید"}{row.label ? ` · ${row.label}` : ""}</small></span>
          <b>{invoiceAmount(row.amount)}</b>
        </li>)}</ul>
      </> : <p className="hint">شرایطی ثبت نشده.</p>}
    </AgreementBox>
    <AgreementBox number={2} title="مشتری چطور تأیید کرد؟">
      <div className="ad-row">{AGREED_HOW.map((entry) => <label key={entry.key} className="ad-o">
        <input type="radio" name="rc-how" value={entry.key} checked={how === entry.key} onChange={() => setHow(entry.key)} />
        <span>{entry.label}</span>
      </label>)}</div>
    </AgreementBox>
    <AgreementBox number={3} title="واقعاً چه چیزی رسید؟">
      <p className="hint">{requiresVerification
        ? "واریز و چک دریافت‌شده را ثبت یا بررسی کنید. مانده‌ای که بعداً پرداخت می‌شود را با سررسید جداگانه وارد کنید."
        : "ردیف‌ها از شرایط پیش‌فاکتور پر شده‌اند. هر چه واقعاً اتفاق افتاده را درست کنید (مثلاً ۱۰ میلیون به‌جای ۲۰ میلیون، یا ۵ چک به‌جای ۴ چک). اطلاعات چک را اگر الان ندارید، بعداً هم می‌شود کامل کرد."}</p>
      {requiresVerification && !rows.length && <p className="hint">دریافتی برای این پیش‌فاکتور ثبت نشده است.</p>}
      <div className="os-rcs">{rows.map((row, index) => <div className={`os-rc k-${row.kind}`} key={row.key}>
        <div className="os-rc-h">
          <span className={`pf-k k-${row.kind}`}>{toFaDigits(index + 1)}</span>
          <select className="select" aria-label="نوع دریافت" data-rc={index} data-k="kind" value={row.kind}
            onChange={(event) => edit(row.key, { kind: event.target.value as Kind, id: undefined })}>
            {kinds.map((kind) => <option key={kind} value={kind}>{receiptLabel[kind]}</option>)}
          </select>
          <label className="field"><span>مبلغ (تومان)</span><input className="input" inputMode="numeric" data-rc={index} data-k="amount"
            value={invoiceAmount(row.amount)} onChange={(event) => {
              const amount = Number(toEnDigits(event.target.value).replace(/[٬,\s]/g, "").replace("٫", ".")) * 10;
              if (Number.isFinite(amount) && amount >= 0) edit(row.key, { amount: Math.round(amount) });
            }} /></label>
          <label className="field"><span>{row.kind === "cash" ? "تاریخ واریز" : "سررسید"}</span>
            <JalaliDatePicker id={`rc-d-${index}`} value={row.date} onChange={(date) => edit(row.key, { date })} /></label>
          {row.kind === "cash" && <label className="field"><span>شماره فیش / پیگیری</span><input className="input ltr" dir="ltr" data-rc={index} data-k="ref"
            value={row.ref} onChange={(event) => edit(row.key, { ref: event.target.value })} /></label>}
          <button type="button" className="icon-btn" data-rcdel={index} aria-label="حذف" onClick={() => setRows(rows.filter((entry) => entry.key !== row.key))}>
            <Icon name="x" size="icon-sm" />
          </button>
        </div>
        {row.kind === "cheque" && <AgreementChequeFields cheque={row.cheque} date={row.date} index={index} onChange={(cheque) => edit(row.key, { cheque })} />}
      </div>)}</div>
      <div className="ad-row">{kinds.map((kind) => <button type="button" key={kind} className="btn btn-sm" data-rcadd={kind}
        onClick={() => setRows([...rows, newReceipt(kind)])}><Icon name="plus" size="icon-sm" />{addLabel[kind]}</button>)}</div>
      <div className="rc-sum">
        <div className="rc-sb" aria-hidden="true">{([cash, cheque, credit]).map((amount, index) =>
          <i key={kinds[index]} className={`k-${kinds[index]}`} style={{ width: `${Math.round(amount / (total || 1) * 100)}%` }} />)}</div>
        <dl><div><dt>جمع کل</dt><dd>{invoiceAmount(total)}</dd></div>
          <div><dt><i className="k-cash" />نقد</dt><dd>{invoiceAmount(cash)}</dd></div>
          <div><dt><i className="k-cheque" />چک ({toFaDigits(checkCount)})</dt><dd>{invoiceAmount(cheque)}</dd></div>
          <div><dt><i className="k-credit" />مانده</dt><dd>{invoiceAmount(credit)}</dd></div>
          <div><dt>تکلیف‌نشده</dt><dd className={remaining ? "red-t" : "green-t"}>{invoiceAmount(remaining)}</dd></div>
        </dl>
        {remaining !== 0 && <button type="button" className="linkish" data-rcrest onClick={() => {
          const last = rows.at(-1);
          if (!last) return setRows([newReceipt("credit", remaining)]);
          if (last.amount + remaining < 0) return setError("مبلغ ردیف آخر برای اصلاح اضافه‌دریافت کافی نیست.");
          edit(last.key, { amount: last.amount + remaining });
        }}><Icon name="refresh" size="icon-sm" /> باقی‌مانده را به ردیف آخر اضافه کن</button>}
      </div>
    </AgreementBox>
    <AgreementBox number={4} title="تصمیم: سفارش قطعی شود؟" decision>
      {differences.length ? <>
        <div className="alert warn"><Icon name="alert" /><span><b>با شرایط پیش‌فاکتور فرق دارد</b>{differences.map((text) => <span key={text}>{text}</span>)}</span></div>
        <label className="ad-flag"><input type="checkbox" id="rc-agree" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
          <span><b>این تغییرات با مشتری توافق شد</b><small>در پرونده ثبت می‌شود</small></span></label>
      </> : <p className="rv-prev"><Icon name="checkCircle" size="icon-sm" />دریافت‌ها مطابق شرایط پیش‌فاکتور است.</p>}
      {requiresVerification && <label className="ad-flag"><input type="checkbox" id="rc-verified" checked={verified} onChange={(event) => setVerified(event.target.checked)} />
        <span>اطلاعات دریافتی را با واریزها و چک‌های واقعی تطبیق دادم.</span></label>}
      <label className="field"><span>توضیح (اختیاری)</span><input className="input" id="rc-n" value={note} onChange={(event) => setNote(event.target.value)} /></label>
      <div className="os-bar">
        <button type="button" className="btn btn-ghost-red" data-rcrej disabled={mutation.isPending} onClick={() => { setError(""); setReject(true); }}>
          <Icon name="x" size="icon-sm" />مشتری نخرید</button>
        <button type="button" className="btn" data-rcext disabled={mutation.isPending}
          onClick={() => send({ action: "extendValidity", agreementVersion: version }, "اعتبار ۳ روز تمدید شد")}>
          <Icon name="clock" size="icon-sm" />تمدید اعتبار (۳ روز)</button>
        <button type="button" className="btn btn-primary btn-lg" data-rcok disabled={remaining !== 0 || mutation.isPending} onClick={confirm}>
          <Icon name="checkCircle" size="icon-sm" />تأیید و قطعی کردن سفارش</button>
      </div>
      {remaining !== 0 && <p className="hint">تا تکلیف کل مبلغ معلوم نشود (نقد، چک یا مانده با تاریخ)، دکمه قطعی فعال نمی‌شود.</p>}
      {error && !reject && <p className="field-error" role="alert">{error}</p>}
    </AgreementBox>
    <Dialog open={reject} title="مشتری نخرید" onClose={() => setReject(false)}>
      <form onSubmit={(event) => {
        event.preventDefault();
        send({ action: "customerDeclined", agreementVersion: version, reason, note: reasonNote }, "لغو شد");
      }} className="stack gap-3" noValidate>
        <label className="field"><span>دلیل *</span><select className="select" id="rj-r" value={reason} onChange={(event) => setReason(event.target.value)}>
          <option value="">انتخاب کنید</option>{LOST_REASONS.map((label) => <option key={label}>{label}</option>)}
        </select></label>
        <label className="field"><span>توضیح</span><input className="input" id="rj-n" value={reasonNote} onChange={(event) => setReasonNote(event.target.value)} /></label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="os-bar"><button type="submit" className="btn btn-danger" disabled={mutation.isPending}>ثبت و لغو پیش‌فاکتور</button></div>
      </form>
    </Dialog>
  </div>;
}
