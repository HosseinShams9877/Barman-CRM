"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import { toEnDigits, toFaDigits } from "@core/formatting";
import { useOrdersQuery } from "@modules/orders/hooks/useOrders";
import { ORDER_STAGES } from "@modules/orders/constants";

const STEPS = ["ثبت سفارش", "تأیید", "آماده‌سازی", "ارسال", "تحویل"];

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
    ? order.status === "done"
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
    const value = toEnDigits(draft).trim().replace(/[–—−]/g, "-").replace(/^([a-z_-]+)(?=\d)/i, (prefix) => prefix.toUpperCase());
    if (value === number && value) void orders.refetch();
    setNumber(value);
  }

  return (
    <section className="card desk-tracking" aria-labelledby="desk-tracking-title">
      <h2 className="h3" id="desk-tracking-title">
        رهگیری سفارش
      </h2>
      <form className="desk-tracking-form" onSubmit={submit}>
        <input
          className="input"
          aria-label="شماره سفارش"
          placeholder="شماره سفارش، مثال ۱۴۰۵-۱۰۲۸"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          required
          maxLength={64}
        />
        <Button type="submit" leadingIcon={<Icon name="search" size="icon-sm" />}>
          رهگیری
        </Button>
      </form>
      <div aria-live="polite">
        {number && orders.isFetching ? <p className="text-muted">در حال رهگیری…</p> : null}
        {number && orders.isError ? <p className="field-error">رهگیری سفارش انجام نشد.</p> : null}
        {number && orders.isSuccess && !order ? (
          <p className="text-muted">سفارشی با این شماره پیدا نشد.</p>
        ) : null}
        {order ? (
          <>
            <div className="desk-tracking-meta">
              <Link href={`/orders/${encodeURIComponent(order.id)}`} className="link ltr">
                {toFaDigits(order.saleNumber ?? order.invoiceNumber ?? order.id)}
              </Link>
              <span>{order.accountName ?? "—"}</span>
              <span
                className="tag-chip"
                data-tone={order.status === "cancelled" ? "danger" : "info"}
              >
                {order.status === "cancelled"
                  ? "لغو شده"
                  : order.status === "done"
                    ? "تحویل شده"
                    : ORDER_STAGES.find((stage) => stage.step === order.stage)?.label}
              </span>
            </div>
            {order.status !== "cancelled" ? (
              <ol className="desk-tracking-steps">
                {STEPS.map((label, index) => (
                  <li
                    key={label}
                    aria-current={step === index ? "step" : undefined}
                    data-complete={index < step}
                  >
                    {index < step ? "✓ " : ""}
                    {label}
                  </li>
                ))}
              </ol>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
