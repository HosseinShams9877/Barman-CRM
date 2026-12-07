import { CustomerWorkspace } from "@modules/customers/components/SalesCustomers";

/**
 * /customers — صفحه حساب‌های مشتری (PHASE_03 §۵).
 *
 * تمام state از سمت سرور از طریق TanStack Query خوانده می‌شود (CD-09) —
 * بدون fetch مستقیم در useEffect. صفحه تنها لایه نمایش است.
 */
export default function CustomersPage() {
  return <CustomerWorkspace />;
}
