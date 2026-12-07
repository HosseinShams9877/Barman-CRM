"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { invoiceDate } from "@modules/orders/lib/invoiceDisplay";

const STEPS = ["ثبت سفارش", "تأیید", "آماده‌سازی", "ارسال", "تحویل"];
const time = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });

export function OrderTracking() {
  const [draft, setDraft] = useState("");
  const [number, setNumber] = useState("");
  const orders = useOrdersQuery(
    {
      id: number,
      q: "",
      page: 1,
      pageSize: 1,
      stage: null,
      status: null,
      ownerId: null,
    },
    number.length > 0,
  );
  const order = orders.data?.items[0];
  const step = order
    ? Boolean(order.deliveredAt)
      ? 4
      : order.stage >= 11
        ? 3
        : order.stage >= 6
          ? 2
          : order.stage >= 2
            ? 1
            : 0
    : 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = toEnDigits(draft).trim().replace(/[–—−]/g, "-").toUpperCase();
    if (value === number && value) void orders.refetch();
    setNumber(value);
  }

  return (
    <section className="card desk-tracking" aria-labelledby="tracking-title">
      <h2 id="tracking-title">
        رهگیری سفارش
      </h2>
      <form className="search" id="track-form" onSubmit={submit}>
        <input
          className="input"
          id="order-number"
          aria-label="شماره سفارش"
          aria-describedby="track-hint"
          placeholder="شماره سفارش، مثال ۱۴۰۵-۱۰۲۸"
          value={draft}
          onChange={(event) => { setDraft(event.target.value); setNumber(""); }}
          autoComplete="off"
          required
          maxLength={64}
        />
        <Button type="submit" className="primary" leadingIcon={<Icon name="search" size="icon-sm" />}>
          رهگیری
        </Button>
      </form>
      <p className="hint" id="track-hint" hidden={Boolean(number)}>شماره سفارش را وارد کنید تا مرحلهٔ فعلی را ببینید.</p>
      <div id="track-result" aria-live="polite">
        {number && orders.isFetching ? <p className="hint">در حال رهگیری…</p> : null}
        {number && orders.isError ? <><p className="hint error">رهگیری سفارش انجام نشد.</p>
          <button className="btn" id="track-retry" type="button" onClick={() => void orders.refetch()}>تلاش دوباره</button></> : null}
        {number && orders.isSuccess && !order ? (
          <p className="hint error">سفارشی با این شماره پیدا نشد</p>
        ) : null}
        {order ? (
          <>
            <div className="meta">
              <strong>{order.accountName ?? "مشتری ثبت‌نشده"}</strong>
              <bdi>{toFaDigits(order.saleNumber ?? order.invoiceNumber ?? order.id)}</bdi>
              <span className="pill">{order.status === "cancelled" ? "لغوشده · " : order.deliveredAt ? "تحویل‌شده · "
                : order.status === "done" ? "بسته‌شده · " : order.returned ? "برگشت‌خورده · " : ""}{STEPS[step]}</span>
              <span className="muted">آخرین به‌روزرسانی {invoiceDate(order.updatedAt || order.stageAt)}، {time.format(order.updatedAt || order.stageAt)}</span>
            </div>
              <ol className="track" aria-label="مسیر سفارش">
                {STEPS.map((label, index) => (
                  <li
                    key={label}
                    aria-current={step === index ? "step" : undefined}
                    className={index < step || (index === 4 && order.deliveredAt) ? "done" : undefined}
                  >
                    <span className="dot" aria-hidden="true">{index < step || (index === 4 && order.deliveredAt) ? "✓" : index === step ? "◉" : "○"}</span>
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
          </>
        ) : null}
      </div>
    </section>
  );
}
