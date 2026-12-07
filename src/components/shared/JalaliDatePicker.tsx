"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@components/ui/Icon";
import {
  addDays, addMonths, daysInMonth, formatJalaliFa, formatJalaliIso, instantToJalali,
  JALALI_MAX_YEAR, JALALI_MIN_YEAR, JALALI_MONTHS, parseJalali, startOfMonth, weekdayIndex,
  type JalaliDate,
} from "@core/calendar";
import { toFaDigits } from "@core/formatting";
import "@/styles/globalCss/date-picker.css";

type Props = {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
};

export function JalaliDatePicker({ id, label, value, onChange, required, disabled, placeholder = "۱۴۰۵/۰۸/۲۰" }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState<JalaliDate | null>(null);
  const [today, setToday] = useState<JalaliDate | null>(null);
  const [host, setHost] = useState<Element | null>(null);
  const selected = parseJalali(value);
  const open = month !== null;

  const show = () => {
    const now = instantToJalali(Date.now());
    setHost(input.current?.closest("dialog[open], [role=dialog]") ?? document.body);
    setToday(now);
    setMonth(startOfMonth(selected ?? now));
  };

  useLayoutEffect(() => {
    if (!open || !input.current || !popup.current) return;
    const field = input.current;
    const panel = popup.current;
    const place = () => {
      const { top, right, bottom } = field.getBoundingClientRect();
      if (bottom < 0 || top > window.innerHeight) {
        setMonth(null);
        return;
      }
      const size = panel.getBoundingClientRect();
      const left = Math.min(Math.max(8, right - size.width), window.innerWidth - size.width - 8);
      panel.style.left = Math.max(8, left) + "px";
      panel.style.top = (bottom + size.height + 14 > window.innerHeight ? Math.max(8, top - size.height - 6) : bottom + 6) + "px";
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(panel);
    (panel.querySelector<HTMLElement>(".s") ?? panel.querySelector<HTMLElement>(".t")
      ?? panel.querySelector<HTMLElement>("[data-dpd]"))?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && event.target !== field && !panel.contains(event.target)) setMonth(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMonth(null);
      field.focus({ preventScroll: true });
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !panel.contains(event.target)) place();
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", scroll, true);
    return () => {
      resize.disconnect();
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [open]);

  const pick = (date: JalaliDate | null) => {
    onChange(date ? formatJalaliIso(date) : "");
    setMonth(null);
    input.current?.focus({ preventScroll: true });
  };

  const move = (date: JalaliDate) => {
    if (date.jy >= JALALI_MIN_YEAR && date.jy <= JALALI_MAX_YEAR) setMonth(date);
  };

  return <>
    <input ref={input} className="input dp-in" id={id} data-dp data-date readOnly autoComplete="off"
      aria-label={label}
      aria-haspopup="dialog" aria-controls={open ? id + "-calendar" : undefined}
      placeholder={placeholder} value={selected ? formatJalaliFa(selected) : ""}
      required={required} disabled={disabled}
      onClick={() => { if (open) setMonth(null); else show(); }}
      onKeyDown={(event) => {
        if (!["Enter", " ", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        if (!open) show();
      }} />
    {host && month && today ? createPortal(
      <div className="dp" id={id + "-calendar"} role="dialog" aria-label="انتخاب تاریخ" dir="rtl" ref={popup}>
        <div className="dp-h">
          <button type="button" className="icon-btn" data-dpn="-1" aria-label="ماه قبل"
            onClick={() => move(addMonths(month, -1))}><Icon name="right" size="icon-sm" /></button>
          <select className="select" data-dpm aria-label="ماه" value={month.jm}
            onChange={(event) => setMonth({ ...month, jm: Number(event.target.value) })}>
            {JALALI_MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
          </select>
          <select className="select" data-dpy aria-label="سال" value={month.jy}
            onChange={(event) => setMonth({ ...month, jy: Number(event.target.value) })}>
            {[...new Set([...Array.from({ length: 7 }, (_, index) => today.jy - 2 + index), month.jy])]
              .filter((year) => year >= JALALI_MIN_YEAR && year <= JALALI_MAX_YEAR)
              .sort((a, b) => a - b).map((year) => <option key={year} value={year}>{toFaDigits(year)}</option>)}
          </select>
          <button type="button" className="icon-btn" data-dpn="1" aria-label="ماه بعد"
            onClick={() => move(addMonths(month, 1))}><Icon name="left" size="icon-sm" /></button>
        </div>
        <div className="dp-w">{["ش", "ی", "د", "س", "چ", "پ", "ج"].map((day) => <span key={day}>{day}</span>)}</div>
        <div className="dp-g">
          {Array.from({ length: weekdayIndex(month) }, (_, index) => <span key={"empty-" + index} />)}
          {Array.from({ length: daysInMonth(month.jy, month.jm) }, (_, index) => {
            const date = { ...month, jd: index + 1 };
            const same = (other: JalaliDate | null) => other?.jy === date.jy && other.jm === date.jm && other.jd === date.jd;
            const active = same(selected);
            return <button type="button" key={date.jd} data-dpd={date.jd}
              className={[same(today) && "t", active && "s"].filter(Boolean).join(" ")}
              aria-pressed={active || undefined} onClick={() => pick(date)}>{toFaDigits(date.jd)}</button>;
          })}
        </div>
        <div className="dp-q">
          {([
            ["امروز", today], ["فردا", addDays(today, 1)], ["یک هفته بعد", addDays(today, 7)],
            ["یک ماه بعد", addMonths(today, 1)], ["دو ماه بعد", addMonths(today, 2)],
          ] as const).map(([label, date]) =>
            <button type="button" key={label} data-dpt={formatJalaliIso(date)} onClick={() => pick(date)}>{label}</button>)}
          {!required && selected ? <button type="button" data-dpt="" className="clr" onClick={() => pick(null)}>پاک کردن</button> : null}
        </div>
      </div>,
      host,
    ) : null}
  </>;
}
