/**
 * hookهای کوئری سفارش‌ها — CD-09 (TanStack React Query v5).
 *
 * fetch مستقیم در useEffect ممنوع است (CLAUDE.md §۶) — همه چیز از طریق
 * این hookها و `apiFetch` انجام می‌شود. polling پیش‌فرض ممنوع (Q-15).
 *
 * پاسخ API بسته به نقش کاربر نسخه کامل یا نسخه noMoney (R-32) است؛
 * بنابراین نوع بازگشتی اتحاد هر دو است و کامپوننت با `"calc" in row`
 * حالت را تشخیص می‌دهد.
 */
"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { ApiError } from "@core/errors";
import { queryKeys } from "@core/query";
import type {
  OrderDetail,
  OrderDetailNoMoney,
  OrderListItem,
  OrderListItemNoMoney,
  OrderListParams,
  OrderListResult,
  PlanResult,
} from "../types/order.types";

/** پارامترهای لیست به‌شکل URL search params. */
function toSearchParams(params: OrderListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("pageSize", String(params.pageSize));
  sp.set("q", params.q);
  if (params.id) sp.set("id", params.id);
  if (params.invoiceState) sp.set("invoiceState", params.invoiceState);
  if (params.excludeDelivered) sp.set("excludeDelivered", "1");
  if (params.stage !== null) sp.set("stage", String(params.stage));
  if (params.status !== null) sp.set("status", params.status);
  if (params.ownerId) sp.set("ownerId", params.ownerId);
  if (params.overdue) sp.set("overdue", "1");
  if (params.incomplete) sp.set("incomplete", "1");
  if (params.bucket) sp.set("bucket", params.bucket);
  if (params.task) sp.set("task", params.task);
  return sp.toString();
}

/** GET /api/orders — لیست سفارش‌ها با فیلتر مرحله/وضعیت/مالک و جستجو. */
export function useOrdersQuery(params: OrderListParams, enabled = true) {
  return useQuery<OrderListResult<OrderListItem | OrderListItemNoMoney>, ApiError>({
    queryKey: queryKeys.orders.list(params),
    enabled,
    queryFn: () =>
      apiFetch<OrderListResult<OrderListItem | OrderListItemNoMoney>>(
        `/api/orders?${toSearchParams(params)}`,
      ),
  });
}

/** GET /api/orders/[id] — جزئیات سفارش با اقلام، پرداخت‌ها و تاریخچه مرحله. */
export function useOrderDetailQuery(id: string | null, view?: "invoice" | "quote-draft") {
  const detailKey = queryKeys.orders.detail(id ?? "");
  return useQuery<OrderDetail | OrderDetailNoMoney, ApiError>({
    queryKey: view ? [...detailKey, view] : detailKey,
    enabled: id !== null,
    queryFn: () => apiFetch<OrderDetail | OrderDetailNoMoney>(`/api/orders/${encodeURIComponent(id ?? "")}${view ? "?view=" + view : ""}`),
  });
}

/** پارامترهای پیش‌نمایش — همان ورودی ایجاد بدون ذخیره. */
export type OrderPreviewParams = {
  line: "prod" | "agency";
  items: { productId: string; qty: number; price: number; discount: number; color: string }[];
  discPct: number;
  discAmt: number;
  ship: number;
  install: number;
  noVat: boolean;
  validDays: number;
  preset: string;
  planBuilder?: {
    pre: number;
    preMode: "pct" | "amt";
    preAmt: number;
    rest: "cash" | "cheque" | "credit";
    n: number;
    gap: "15d" | "1m" | "2m" | "3m";
    first: "15d" | "1m" | "2m" | "3m";
  };
};

/** خروجی پیش‌نمایش — مبالغ محاسبه‌شده و برنامه پرداخت (سرور). */
export type OrderPreviewResult = {
  calc: { sub: number; disc: number; extra: number; net: number; vat: number; total: number };
  plan: PlanResult;
  discountCap?: number | null;
};

/**
 * POST /api/orders/preview — محاسبه مبالغ و برنامه پرداخت بدون ذخیره.
 * `params === null` یعنی پیش‌نمایش غیرفعال است (تب پرداخت بسته).
 */
export function useOrderPreviewQuery(params: OrderPreviewParams | null, quote = false) {
  return useQuery<OrderPreviewResult, ApiError>({
    queryKey: quote ? [...queryKeys.orders.preview(params), "quote"] : queryKeys.orders.preview(params),
    enabled: params !== null,
    placeholderData: quote ? keepPreviousData : undefined,
    queryFn: () =>
      apiFetch<OrderPreviewResult>(quote ? "/api/orders/preview?view=quote" : "/api/orders/preview", { method: "POST", json: params }),
  });
}
