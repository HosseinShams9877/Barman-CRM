import { AdminPage } from "@modules/admin";
import type { Metadata } from "next";

/**
 * /admin/users — تب «کاربران و دسترسی‌ها» (آیتم سایدبار Demo).
 *
 * همان صفحه /admin با تب اولیه users. مجوز واقعی در مسیر API است
 * (admin.users — CD-05/R-02)؛ این مسیر فقط لایه نمایش است.
 */
export const metadata: Metadata = { title: "پنل ادمین | بارمان" };

export default function AdminUsersRoute() {
  return <div data-admin-products-page=""><AdminPage initialTab="users" /></div>;
}
