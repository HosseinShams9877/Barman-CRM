/**
 * OrderPipeline — نوار مراحل سفارش، دقیقاً هم‌شکل Demo (app/order.js:60-66
 * `stepsHtml` و br.css `.br-step.os-steps`).
 *
 * Demo مراحل پرش‌شده را در این نوار نشان نمی‌دهد (`stageList()` فقط
 * مراحل غیرپرش‌شده را برمی‌گرداند) و برای هر مرحله، اگر زمان ورود
 * ثبت شده باشد، تاریخ کوتاه را زیر عنوان می‌آورد (`o.times`).
 */
"use client";

import { Icon } from "@components/ui/Icon";
import { formatJalaliFa, instantToJalali } from "@core/calendar";
import { toFaDigits } from "@core/formatting";
import { ORDER_STAGES } from "../constants/orderStage";
import type { OrderStageKey } from "../constants/orderStage";
import type { OrderStatus } from "../constants/orderMeta";

export type OrderPipelineProps = {
  /** شماره مرحله‌ی فعلی (۱..۱۱). */
  stage: number;
  stageKey: OrderStageKey;
  status: OrderStatus;
  /** مراحل پرش‌شده — معمولاً ۶/۷/۸. */
  skipped: number[];
  /** زمان ورود به هر مرحله (کلید مرحله → UTC ms) — Demo `o.times`. */
  times?: Readonly<Record<string, number>>;
};

/**
 * نمایش نوار مراحل — همه‌ی مراحل غیرپرش‌شده، با تیک برای مراحل
 * انجام‌شده و برجسته‌سازی مرحله‌ی جاری (Demo: done/on).
 */
export function OrderPipeline({ stage, status, skipped, times }: OrderPipelineProps) {
  const visible = ORDER_STAGES.filter((s) => !skipped.includes(s.step));
  return (
    <ol className="br-step os-steps" aria-label="مراحل سفارش">
      {visible.map((s) => {
        const done = status === "done" || s.step < stage;
        const on = status === "open" && s.step === stage;
        const at = times?.[s.key];
        return (
          <li key={s.key} className={done ? "done" : on ? "on" : ""} title={s.action}>
            <span>
              {done ? <Icon name="checkCircle" size="icon-sm" /> : toFaDigits(s.step)}
            </span>
            <b>{s.label}</b>
            {at ? <small>{formatJalaliFa(instantToJalali(at))}</small> : null}
          </li>
        );
      })}
    </ol>
  );
}
