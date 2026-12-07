import { JalaliDatePicker } from "@components/shared/JalaliDatePicker";
import { MoneyInput } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import { addDays, formatJalaliIso, instantToJalali } from "@core/calendar";
import { formatTomanInput, parseTomanInputToRial, toFaDigits } from "@core/formatting";
import { PAYMENT_KIND_LABELS, PAYMENT_PRESETS, PLAN_GAPS } from "../constants";
import { invoiceAmount } from "../lib/invoiceDisplay";
import type { PlanParams } from "../services/planGenerator";
import type { PlanRow } from "../types/order.types";

const presetDetails: Record<string, string> = {
  full: "۱۰۰‏٪ هنگام تأیید",
  half: "۵۰‏٪ نقد · ۱ چک یک‌ماهه",
  "3chq": "۳۰‏٪ نقد · ۳ چک ماهانه",
  deliv: "۵۰‏٪ نقد · ۵۰‏٪ هنگام تحویل",
};
const terms = PLAN_GAPS.filter((option) => option.key !== "3m");
const columns = ["#", "نوع", "مبلغ (تومان)", "سهم", "موعد", "توضیح", ""];

function Choice<T extends string | number>({ name, value, current, label, onSelect }: {
  name: string; value: T; current: T; label: string; onSelect: (value: T) => void;
}) {
  return <label className="ad-o"><input type="radio" name={name} value={value} checked={current === value}
    onChange={() => onSelect(value)} /><span>{label}</span></label>;
}

type Props = {
  total: number;
  builder: PlanParams;
  preset: string;
  automaticRows: PlanRow[];
  manualRows: PlanRow[] | null;
  pending: boolean;
  onPreset: (preset: typeof PAYMENT_PRESETS[number]) => void;
  onBuilder: (patch: Partial<PlanParams>) => void;
  onRows: (rows: PlanRow[] | null) => void;
};

export function QuotePlanEditor({ total, builder, preset, automaticRows, manualRows, pending, onPreset, onBuilder, onRows }: Props) {
  const rows = manualRows ?? automaticRows;
  const difference = total - rows.reduce((sum, row) => sum + row.amount, 0);
  const balanced = Math.abs(difference) < 1;
  const last = rows.at(-1);
  const edit = (index: number, patch: Partial<PlanRow>) => onRows(rows.map((row, pos) => pos === index ? { ...row, ...patch } : row));
  const share = (amount: number) => total > 0 ? Math.round(amount / total * 100) : 0;
  return <fieldset className="pf-payment" disabled={pending}>
    <div className="pf-pre">{PAYMENT_PRESETS.map((item) => {
      const selected = !manualRows && item.key === preset;
      return <button type="button" className={"pf-pc" + (selected ? " on" : "")} key={item.key} data-pre={item.key}
        aria-pressed={selected} onClick={() => onPreset(item)}>
        <b>{item.label}</b><small>{presetDetails[item.key]}</small>
        <span className="pf-mini" aria-hidden="true"><i data-kind="cash" style={{ width: item.pre + "%" }} />
          <i data-kind={item.rest} style={{ width: 100 - item.pre + "%" }} /></span>
      </button>;
    })}</div>
    <div className={"pf-b" + (manualRows ? " off" : "")}>
      <p className="pf-bt">{preset && !manualRows ? "یا الگو را کم و زیاد کنید:" : "شرایط دلخواه:"}</p>
      <div className="pf-q"><span>پیش‌پرداخت نقد</span><div className="ad-row">
        {[0, 20, 30, 50, 70, 100].map((pre) => <Choice name="pb-pre" key={pre} value={pre}
          current={builder.preMode === "amt" ? -1 : builder.pre}
          label={pre ? toFaDigits(pre) + "‏٪" : "ندارد"} onSelect={() => onBuilder({ pre, preMode: "pct" })} />)}
        <Choice name="pb-pre" value="amt" current={builder.preMode} label="مبلغ دلخواه"
          onSelect={() => onBuilder({ preMode: "amt", preAmt: builder.preAmt || Math.max(1, Math.round(total * (builder.pre || 30) / 100)) })} />
      </div>{builder.preMode === "amt" && <MoneyInput id="pb-amt" className="pf-amt" aria-label="مبلغ پیش‌پرداخت"
        value={formatTomanInput(builder.preAmt)} onChange={(value) => onBuilder({ preAmt: parseTomanInputToRial(value) || 0 })} />}</div>
      {(builder.preMode === "amt" || builder.pre < 100) && <>
        <div className="pf-q"><span>باقی‌مانده</span><div className="ad-row">
          {([["cheque", "با چک"], ["credit", "هنگام تحویل"], ["cash", "واریز بعدی"]] as const).map(([rest, label]) =>
            <Choice key={rest} name="pb-rest" value={rest} current={builder.rest} label={label} onSelect={() => onBuilder({ rest })} />)}
        </div></div>
        {builder.rest === "cheque" && <div className="pf-q"><span>تعداد چک</span><div className="ad-row">
          {[1, 2, 3, 4, 5, 6].map((n) => <Choice name="pb-n" key={n} value={n} current={builder.n} label={toFaDigits(n)}
            onSelect={() => onBuilder({ n })} />)}
        </div></div>}
        {builder.rest !== "credit" && <div className="pf-q"><span>{builder.rest === "cheque" ? "اولین چک" : "زمان واریز دوم"}</span>
          <div className="ad-row">{terms.map(({ key, label }) => <Choice key={key} name="pb-first" value={key} current={builder.first}
            label={label + " بعد"} onSelect={() => onBuilder({ first: key })} />)}</div>
        </div>}
        {builder.rest === "cheque" && builder.n > 1 && <div className="pf-q"><span>فاصله چک‌ها</span><div className="ad-row">
          {terms.map(({ key, label }) => <Choice key={key} name="pb-gap" value={key} current={builder.gap} label={"هر " + label}
            onSelect={() => onBuilder({ gap: key })} />)}
        </div></div>}
      </>}
      {manualRows && <p className="pf-man"><Icon name="edit" size="icon-sm" />ردیف‌ها را دستی تغییر داده‌اید.
        <button type="button" className="linkish" data-pbre onClick={() => onRows(null)}>برگرداندن به حالت خودکار</button>
      </p>}
    </div>
    <div className="pf-res">
      <div className="pf-rh"><b>برنامه پرداخت</b><small>برای تغییر دستی، هر ردیف را مستقیم ویرایش کنید</small></div>
      {rows.length > 0 && <div className="pf-bar" aria-hidden="true">{rows.map((row, index) =>
        <i key={index} data-kind={row.kind} style={{ width: Math.max(2, share(row.amount)) + "%" }} title={PAYMENT_KIND_LABELS[row.kind]} />)}</div>}
      <div className="table-wrap">
        <table className="tbl os-plan quote-payment">
          <colgroup><col className="quote-index" /><col className="quote-kind" /><col className="quote-amount" />
            <col className="quote-share" /><col className="quote-due" /><col /><col className="quote-remove" /></colgroup>
          <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => {
            const number = toFaDigits(index + 1);
            return <tr key={index}>
              <td><span className="pf-k" data-kind={row.kind}>{number}</span></td>
              <td><select className="select" aria-label={"نوع پرداخت ردیف " + number} value={row.kind}
                onChange={(event) => edit(index, { kind: event.target.value as PlanRow["kind"] })}>
                {Object.entries(PAYMENT_KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></td>
              <td><MoneyInput id={"pl-amount-" + index} aria-label={"مبلغ پرداخت ردیف " + number}
                value={formatTomanInput(row.amount)} onChange={(value) => edit(index, { amount: parseTomanInputToRial(value) || 0 })} /></td>
              <td className="muted">{toFaDigits(share(row.amount))}‏٪</td>
              <td className="quote-date-cell"><JalaliDatePicker id={"pl-d-" + index} label={"موعد پرداخت ردیف " + number} value={row.due ?? ""}
                placeholder={row.kind === "cash" ? "هنگام تأیید" : "انتخاب تاریخ"} onChange={(due) => edit(index, { due: due || null })} /></td>
              <td><textarea className="input quote-payment-note" rows={2} aria-label={"توضیح پرداخت ردیف " + number}
                value={row.label} onChange={(event) => edit(index, { label: event.target.value })} /></td>
              <td><button type="button" className="icon-btn" data-pldel={index} aria-label="حذف"
                onClick={() => onRows(rows.filter((_, pos) => pos !== index))}><Icon name="x" size="icon-sm" /></button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <button type="button" className="btn btn-sm" data-pladd onClick={() => onRows([...rows, {
        kind: "cheque", amount: 0, due: formatJalaliIso(addDays(instantToJalali(Date.now()), 30)), label: "",
      }])}><Icon name="plus" size="icon-sm" />افزودن ردیف</button>
      {rows.length > 0 ? <p className={"os-plsum " + (balanced ? "ok" : "bad")}>
        <Icon name={balanced ? "checkCircle" : "alert"} size="icon-sm" />
        {balanced ? "جمع ردیف‌ها با جمع کل (" + invoiceAmount(total) + " تومان) برابر است."
          : <>جمع ردیف‌ها {invoiceAmount(total - difference)} است؛ {invoiceAmount(Math.abs(difference))} تومان {difference > 0 ? "کم است" : "زیاد است"}
            {last && <button type="button" className="linkish" data-plfix disabled={last.amount + difference <= 0}
              onClick={() => edit(rows.length - 1, { amount: last.amount + difference })}>درست کن</button>}</>}
      </p> : <p className="hint">یکی از الگوها را انتخاب کنید.</p>}
    </div>
  </fieldset>;
}
