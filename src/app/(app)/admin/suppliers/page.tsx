import { AdminPage } from "@modules/admin";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "پنل ادمین | بارمان" };

export default function AdminSuppliersRoute() {
  return <div data-admin-products-page=""><AdminPage initialTab="suppliers" /></div>;
}
