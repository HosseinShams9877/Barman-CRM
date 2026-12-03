"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { OrderFormDialog } from "@modules/orders/components/OrderFormDialog";

/**
 * /orders/new — باز کردن مستقیم فرم پیش‌فاکتور جدید (فاز ۱۰).
 *
 * پیوند مستقیم، فرم را با مشتری یا سرنخ انتخاب‌شده باز می‌کند.
 * با بستن فرم، فهرست سفارش‌ها باز می‌شود.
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
