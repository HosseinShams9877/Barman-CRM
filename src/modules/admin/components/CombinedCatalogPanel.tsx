"use client";
import Link from "next/link";
import { useUrlHash } from "@core/utils/useUrlHash";
import { ErrorState, LoadingState } from "@components/feedback";
import { PageHeader } from "@components/shared/PageHeader";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { ProductCatalog } from "./ProductCatalog";
import { MaterialCatalog } from "./MaterialCatalog";

export function CombinedCatalogPanel({ view }: { view: "settings" | "combined" }) {
  const me = useMeQuery();
  const hash = useUrlHash();
  const permissions = me.data?.permissions ?? [];
  const title = view === "settings" ? "تنظیمات کالا" : "محصولات و مواد اولیه";
  const canReadMaterials = permissions.includes("catalog.materials.read");
  const materials = view === "combined" && hash === "#materials" && canReadMaterials;
  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;
  if (!permissions.includes("catalog.products.read")) return <ErrorState message="دسترسی به کاتالوگ ندارید." />;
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
