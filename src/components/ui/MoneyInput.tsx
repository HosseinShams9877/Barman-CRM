"use client";

/**
 * MoneyInput — ورودی مبلغ به **تومان** با قالب‌بندی زندهٔ جداکننده هزارگان.
 *
 * - نمایش با ارقام لاتین و «,» (en-US) — همان قالب formatToman.
 * - مقدار ذخیره‌شده در فرم همان رشتهٔ فرمت‌شده است؛ هنگام ارسال با
 *   `parseTomanInputToRial` به ریال تبدیل می‌شود (API خام می‌ماند).
 * - مکان نشانگر پس از هر قالب‌بندی حفظ می‌شود.
 */
import { useId, useRef } from "react";
import { cn } from "@core/utils";
import { formatTomanTyping } from "@core/formatting";

export type MoneyInputProps = {
  id?: string;
  name?: string;
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  /** مقدار فرمت‌شده به تومان (رشته). */
  value: string;
  /** دریافت مقدار فرمت‌شده (بدون تغییر واحد). */
  onChange: (formatted: string) => void;
  /** کلاس پوشش فیلد (مثلاً grow). */
  className?: string;
  /** کلاس خود ورودی. */
  inputClassName?: string;
  "aria-label"?: string;
};

/** تعداد ارقام پیش از مکان نشانگر — برای بازگرداندن نشانگر بعد از قالب‌بندی. */
function digitsBefore(text: string, caret: number): number {
  return text.slice(0, caret).replace(/\D/g, "").length;
}

/** مکان نشانگر بعد از n رقم در متن فرمت‌شده. */
function caretAfterDigits(formatted: string, n: number): number {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]!)) {
      seen += 1;
      if (seen === n) return i + 1;
    }
  }
  return formatted.length;
}

export function MoneyInput({
  id,
  name,
  label,
  hint,
  error,
  required,
  disabled,
  readOnly,
  placeholder,
  value,
  onChange,
  className,
  inputClassName,
  "aria-label": ariaLabel,
}: MoneyInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const inputId = id ?? name ?? generatedId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const el = e.target;
    const before = digitsBefore(el.value, el.selectionStart ?? el.value.length);
    const next = formatTomanTyping(el.value);
    onChange(next);
    // پس از رندر با مقدار جدید، نشانگر را بعد از همان تعداد رقم بگذار.
    const raf =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame
        : (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0);
    raf(() => {
      const input = ref.current;
      if (!input) return;
      const pos = caretAfterDigits(next, before);
      input.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className={cn("field", className)}>
      {label ? (
        <label className="field-label" htmlFor={inputId}>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        name={name}
        className={cn("input", inputClassName)}
        type="text"
        inputMode="numeric"
        dir="ltr"
        autoComplete="off"
        value={value}
        onChange={handleChange}
        readOnly={readOnly}
        aria-readonly={readOnly ? "true" : undefined}
        aria-label={ariaLabel}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedBy}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
      />
      {error ? (
        <p className="field-error" id={`${inputId}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint" id={`${inputId}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
