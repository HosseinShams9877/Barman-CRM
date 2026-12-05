"use client";

import { useState } from "react";
import { Button } from "@components/ui";
import { addMonths, daysInMonth, formatJalaliIso, instantToJalali, JALALI_MONTHS, JALALI_WEEKDAYS, parseJalali, startOfMonth, weekdayIndex } from "@core/calendar";
import { toFaDigits } from "@core/formatting";

export function FollowupCalendar({ value, onChange, onClose }: { value: string; onChange: (value: string) => void; onClose: () => void }) {
  const [month, setMonth] = useState(() => startOfMonth(parseJalali(value) ?? instantToJalali(Date.now())));
  return <section className="card stack gap-2" aria-label="تقویم پیگیری">
    <div className="toolbar">
      <Button variant="ghost" size="sm" onClick={() => setMonth(addMonths(month, -1))}>ماه قبل</Button>
      <b>{JALALI_MONTHS[month.jm - 1]} {toFaDigits(month.jy)}</b>
      <Button variant="ghost" size="sm" onClick={() => setMonth(addMonths(month, 1))}>ماه بعد</Button>
      <Button variant="ghost" size="sm" onClick={onClose}>بستن تقویم</Button>
    </div>
    <div className="lead-followup-calendar">
      {JALALI_WEEKDAYS.map((day) => <abbr title={day} key={day}>{day[0]}</abbr>)}
      {Array.from({ length: weekdayIndex(month) }, (_, i) => <span key={"offset-" + i} aria-hidden="true" />)}
      {Array.from({ length: daysInMonth(month.jy, month.jm) }, (_, i) => {
        const date = formatJalaliIso({ ...month, jd: i + 1 });
        return <Button key={date} size="sm" variant={value === date ? "primary" : "ghost"}
          aria-label={toFaDigits(date)} onClick={() => { onChange(date); onClose(); }}>{toFaDigits(i + 1)}</Button>;
      })}
    </div>
  </section>;
}
