"use client";
import Link from "next/link";
import { redirect } from "next/navigation";
import { useUrlHash } from "@core/utils/useUrlHash";
import { ErrorState, LoadingState } from "@components/feedback";
import { PageHeader } from "@components/shared/PageHeader";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { ProductCatalog } from "./ProductCatalog";
import { MaterialCatalog } from "./MaterialCatalog";
import { AdminPage } from "./AdminPage";

export function PanelProducts() {
  const me = useMeQuery();
  if (me.isPending) return <LoadingState label="بارگذاری نشست…" />;
  const role = me.data?.roles[0];
  if (role === "management" && me.data?.panelFeatures?.includes("view:product-settings") !== false) {
    redirect("/admin/product-settings");
  }
  if (role === "management" || role === "sales") {
    const permissions = me.data?.permissions ?? [];
    if (!permissions.includes("catalog.products.read")) return <ErrorState message="دسترسی به کاتالوگ ندارید." />;
    return <ProductCatalog canEdit={false} title="محصولات"
      showMaterials={role === "management" && permissions.includes("catalog.materials.read")} />;
  }
  return <AdminPage initialTab="products" />;
}

export function CombinedCatalogPanel({ view }: { view: "settings" | "combined" }) {
  const me = useMeQuery();
  const hash = useUrlHash();
  const permissions = me.data?.permissions ?? [];
  const title = view === "settings" ? "تنظیمات کالا" : "محصولات و مواد اولیه";
  const canReadMaterials = permissions.includes("catalog.materials.read");
  const materials = view === "combined" && hash === "#materials" && canReadMaterials;
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!permissions.includes("catalog.products.read")) return <ErrorState message="دسترسی به کاتالوگ ندارید." />;
  if (view === "settings") return <ProductCatalog title={title} canEdit={permissions.includes("catalog.products.edit")}
    showMaterials={me.data?.roles[0] === "management" && canReadMaterials}
    canEditMaterials={permissions.includes("catalog.materials.edit")} />;
  // مالی: همان صفحه فقط‌خواندنی دمو (products.html?as=finance) با سه تب خط محصول.
  if (me.data?.roles[0] === "finance") return <ProductCatalog title={title} canEdit={false} showMaterials={canReadMaterials} />;
  if (me.data?.roles[0] === "production") return <ProductCatalog key={materials ? "raw" : "prod"}
    title={title} canEdit={permissions.includes("catalog.products.edit")} showMaterials={canReadMaterials}
    initialLine={materials ? "raw" : "prod"} />;
  return <>
    <PageHeader title={title} icon="box" />
    {view === "combined" && canReadMaterials ? <nav aria-label="بخش کاتالوگ" className="toolbar panel-filter-bar">
      <Link className={materials ? "btn" : "btn btn-primary"} href="#products" aria-current={!materials ? "page" : undefined}>محصولات</Link>
      <Link className={materials ? "btn btn-primary" : "btn"} href="#materials" aria-current={materials ? "page" : undefined}>مواد اولیه</Link>
    </nav> : null}
    <section className="card admin-table-panel">
      {materials ? <MaterialCatalog canEdit={permissions.includes("catalog.materials.edit")} />
        : <ProductCatalog canEdit={permissions.includes("catalog.products.edit")} />}
    </section>
  </>;
}
