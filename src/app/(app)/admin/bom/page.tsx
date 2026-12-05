import { AdminPage } from "@modules/admin";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "پنل ادمین | بارمان" };

export default async function AdminBomRoute({ searchParams }: {
  searchParams: Promise<{ product?: string | string[] }>;
}) {
  const { product } = await searchParams;
  return <div data-admin-products-page=""><AdminPage initialTab="bom" initialProductId={typeof product === "string" ? product : product?.[0]} /></div>;
}
