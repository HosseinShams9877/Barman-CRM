import type { Metadata } from "next";
import { AdminPage } from "@modules/admin";

export const metadata: Metadata = { title: "پنل ادمین | بارمان" };

export default function AdminListsRoute() {
  return <AdminPage initialTab="lists" />;
}
