"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { OrderFormDialog } from "@modules/orders";

/**
 * /orders/new — باز کردن مستقیم فرم پیش‌فاکتور جدید (فاز ۱۰).
 *
 * کلیک «پیش‌فاکتور جدید» در سایدبار به این مسیر می‌رود تا فرم بدون
 * نمایش فهرست سفارش‌ها باز شود. بستن فرم → بازگشت به فهرست.
 */
export default function NewOrderPage() {
  const router = useRouter();
  const search = useSearchParams();
  return (
    <div className="container-app py-8">
      <OrderFormDialog
        open
        onClose={() => router.push("/orders")}
        leadId={search.get("lead")}
        accountId={search.get("account")}
      />
    </div>
  );
}
