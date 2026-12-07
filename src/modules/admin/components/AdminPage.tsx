"use client";

import Link from "next/link";
import { LoadingState } from "@components/feedback";
import { PageHeader } from "@components/shared/PageHeader";
import { Icon, type IconName } from "@components/ui/Icon";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { AccountList } from "@modules/customers/components/AccountList";
import { ADMIN_TABS, type AdminTabKey } from "../constants/tabs";
import { ProductCatalog } from "./ProductCatalog";
import { MaterialCatalog } from "./MaterialCatalog";
import { BomEditor } from "./BomEditor";
import { SuppliersPanel } from "./SuppliersPanel";
import { AccessPanel } from "./AccessPanel";
import { ListsEditor } from "./ListsEditor";
import { SettingsPanel } from "./SettingsPanel";
import { LeadColsPanel } from "./LeadColsPanel";
import { AccountTypesPanel } from "./AccountTypesPanel";

const TAB_ICONS: Readonly<Record<AdminTabKey, IconName>> = {
  products: "box", materials: "flask", bom: "clipboard", customers: "users",
  suppliers: "store", users: "user", lists: "list", leadcols: "grid",
  accounttypes: "tag", settings: "gear",
};

/**
 * صفحه مدیریت — تعریف و تنظیمات (PHASE_07 §۱۰ / فاز ۸: ۹ تب Demo).
 *
 * ساختار برگرفته از app/admin.js — ۹ تب (products، materials، bom،
 * customers، suppliers، users، lists، leadcols، settings). customers تب
 * مشتریان Demo را در پوسته مدیریت نشان می‌دهد (از AccountList ماژول
 * مشتریان استفاده می‌کند) و leadcols ستون‌های بورد سرنخ را.
 *
 * `initialTab` تب آغازین است (مسیرهای /admin/users و /admin/settings).
 * تب‌های قابل دیدن بر اساس مجوز نشست فیلتر می‌شوند (SEE در
 * admin.js:11) — سرور همچنان منبع حقیقت هر مسیر API است (R-02).
 */
export function AdminPage({ initialTab = "products", title, initialProductId }: { initialTab?: AdminTabKey; title?: string; initialProductId?: string }) {
  const me = useMeQuery();
  const permissions = new Set(me.data?.permissions ?? []);
  const visibleTabs = ADMIN_TABS.filter((t) => permissions.has(t.read));
  const requested = visibleTabs.find((t) => t.key === initialTab);
  const current = requested ?? (initialTab === "lists" || initialTab === "leadcols" ? undefined : visibleTabs[0]);

  if (me.isLoading) return <LoadingState label="بارگذاری نشست…" />;

  if (!current) {
    return <p className="hint">شما به بخش مدیریت دسترسی ندارید.</p>;
  }

  const canEdit = permissions.has(current.write);
  if (current.key === "leadcols") {
    return (
      <div className="demo-products">
        <header className="page-head"><div className="title-group"><h1>{title ?? current.label}</h1></div></header>
        <LeadColsPanel canEdit={canEdit} />
      </div>
    );
  }
  if (current.key === "lists" || current.key === "settings") {
    return (
      <div className="admin-lists-page col" id="page">
        <header className="ac-head">
          <div className="ac-head-t">
            <span className="ac-head-i"><Icon name={TAB_ICONS[current.key]} /></span>
            <div><h2>{current.label}</h2></div>
          </div>
        </header>
        <section className="card ld-card">
          {me.data?.roles[0] !== "admin" ? (
            <div className="seg-tabs ld-tabs" role="tablist" aria-label="بخش‌های مدیریت">
              {visibleTabs.filter(({ key }) => key !== "accounttypes" && key !== "leadcols").map((tab) => (
                <Link key={tab.key} href={`/admin/${tab.key}`} role="tab" aria-selected={tab.key === current.key}>
                  {tab.key === "users" ? "کاربران و دسترسی" : tab.label}
                </Link>
              ))}
            </div>
          ) : null}
          {current.key === "lists" ? <ListsEditor canEdit={canEdit} /> : <SettingsPanel canEdit={canEdit} />}
        </section>
      </div>
    );
  }
  const products = current.key === "products";
  const materials = current.key === "materials";
  const bom = current.key === "bom";
  const suppliers = current.key === "suppliers";
  const users = current.key === "users";

  return (
    <div className="flex flex-col gap-6">
      {current.key !== "customers" && !products && !materials && !bom && !suppliers && !users ? <PageHeader title={title ?? current.label} icon={TAB_ICONS[current.key]} /> : null}

      {me.data?.roles.includes("management") && !title ? <div className="seg-tabs" role="tablist" aria-label="بخش‌های مدیریت">
        {visibleTabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/${t.key}`}
            role="tab"
            aria-selected={t.key === current.key}
          >
            {t.label}
          </Link>
        ))}
      </div> : null}

      {products ? <ProductCatalog canEdit={canEdit} title={title ?? current.label} /> :
      materials ? <MaterialCatalog canEdit={canEdit} title={title ?? current.label} /> :
      bom ? <BomEditor canEdit={canEdit} title={title ?? current.label} includeInactive={me.data?.roles[0] !== "production"} initialProductId={initialProductId} /> :
      suppliers ? <SuppliersPanel canEdit={canEdit} title={title ?? current.label} /> :
      users ? <AccessPanel canEdit={canEdit} title={title ?? current.label} /> :
      <section className={current.key === "customers" ? "stack gap-4" : "card"} role="tabpanel" aria-label={current.label}>
        {current.key === "customers" ? <AccountList /> : null}
        {current.key === "accounttypes" ? <AccountTypesPanel canEdit={canEdit} /> : null}
      </section>}
    </div>
  );
}
