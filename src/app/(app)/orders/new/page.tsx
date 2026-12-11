"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { OrderFormDialog } from "@modules/orders/components/OrderFormDialog";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { LoadingState } from "@components/feedback";

/**
 * /orders/new — فرم پیش‌فاکتور جدید در محتوای صفحه.
 *
 * پیوند مستقیم، فرم را با مشتری یا سرنخ انتخاب‌شده باز می‌کند.
 * با بستن فرم، فهرست سفارش‌ها باز می‌شود.
 */
export default function NewOrderPage() {
  const router = useRouter();
  const search = useSearchParams();
  const me = useMeQuery();
  if (me.isPending) return <LoadingState label="بارگذاری نشست…" />;
  if (!me.data?.permissions.includes("orders.create") || me.data.panelFeatures?.includes("quoteCreate") === false) {
    return <p className="error" role="alert">دسترسی به ثبت پیش‌فاکتور را ندارید.</p>;
  }
  const role = me.data?.roles[0];
  const quoteRole = role === "management" || role === "sales" || role === "salesManager" ? role : undefined;
  const backHref = quoteRole
    ? search.get("from") === "draft" && role === "sales" ? "/orders?task=draft"
      : search.get("from") === "invoices" ? "/invoices" : search.has("lead") && role !== "management" ? "/leads" : "/"
    : "/orders";
  return (
    <div className="container-app py-8">
      <OrderFormDialog
        open
        inline
        onClose={() => router.push(backHref)}
        leadId={search.get("lead")}
        accountId={search.get("account")}
        canRecordCosts={role === "management"}
        quoteRole={quoteRole}
      />
    </div>
  );
}
