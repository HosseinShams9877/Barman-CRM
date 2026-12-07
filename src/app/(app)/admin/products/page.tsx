import { PanelProducts } from "@modules/admin/components/CombinedCatalogPanel";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "محصولات | بارمان" };

/**
 * /admin/products — تب «محصولات» (آیتم سایدبار Demo — admin.html#products).
 *
 * همان صفحه /admin با تب اولیه products. مجوز واقعی در مسیر API است
 * (CD-05/R-02)؛ این مسیر فقط لایه نمایش است.
 */
export default function AdminProductsRoute() {
  return <div data-admin-products-page=""><PanelProducts /></div>;
}
