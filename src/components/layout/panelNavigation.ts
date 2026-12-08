import type { Permission, Role } from "@core/permissions";
import type { IconName } from "@components/ui/Icon";

export type NavItem = { label: string; href: string; icon?: IconName; permission?: Permission };
export type NavGroup = {
  caption?: string;
  disclosure?: { id: string; label: string; icon?: IconName };
  entries: readonly (NavItem | NavGroup)[];
};

const link = (label: string, href: string, icon?: IconName, permission?: Permission): NavItem => ({
  label,
  href,
  icon,
  permission,
});

const home = link("میز کار", "/", "grid");
const products = link("محصولات", "/admin/products", "box", "catalog.products.read");
const customers = link("مشتریان", "/customers", "users", "customers.view");
const materials = link("مواد اولیه", "/admin/materials", "flask", "catalog.materials.read");
const formula = link("فرمول تولید", "/admin/bom", "clipboard", "catalog.bom.read");
const quotes = link("پیش‌فاکتورها", "/invoices", "filePlus", "orders.view");
const leads = link("سرنخ‌ها و پیگیری‌ها", "/leads", "phone", "leads.view");
const salesCatalog = { caption: "اطلاعات پایه", entries: [products, customers] };

const accounting: NavGroup = {
  disclosure: { id: "accounting", label: "حسابداری", icon: "coins" },
  entries: [
    link("حساب‌های دریافتنی", "/finance#rec", "download", "finance.view"),
    link("حساب‌های پرداختنی", "/finance#pay", "upload", "finance.view"),
    {
      disclosure: { id: "checks", label: "چک‌ها", icon: "card" },
      entries: [
        link("چک‌های دریافتنی", "/finance#rec-c", "download", "finance.view"),
        link("چک‌های پرداختنی", "/finance#pay-c", "upload", "finance.view"),
      ],
    },
  ],
};

export const PANEL_NAVIGATION: Readonly<Record<Role, readonly NavGroup[]>> = {
  management: [
    {
      caption: "میز کار",
      entries: [
        home,
        link("فاکتورها", "/invoices", "filePlus", "orders.view"),
        link("خریدها", "/buys", "cart", "purchasing.view"),
        link("تنظیمات کالا", "/admin/product-settings", "gear", "catalog.products.read"),
        link("مغایرت‌های دپو", "/stock/intake/depot/review", "warehouse", "inventory.view"),
        link("تأیید خروج دستی دپو", "/stock/exits/depot/review", "box", "inventory.view"),
        link("تأیید خروج مواد اولیه", "/stock/exits/raw/review", "box", "inventory.view"),
        link("گزارش مالی و سوددهی", "/reports#fin", "chart", "reports.view"),
      ],
    },
    // Legacy routes stay available by URL. The active dashboard.js menu omits these shortcuts.
    /*
    {
      caption: "کارهای من",
      entries: ROLE_TASKS.management.map((task) => link(task.name, `/orders?task=${task.key}`, task.icon, "orders.view")),
    },
    {
      caption: "خرید مواد اولیه و کالا",
      entries: [
        link("خرید جدید", "/buys?new=1", "plus", "purchasing.edit"),
        link("همه خریدها", "/buys", "cart", "purchasing.view"),
      ],
    },
    {
      caption: "سفارش‌ها",
      entries: [
        link("مسیر سفارش‌ها", "/orders", "layers", "orders.view"),
        link("پیش‌فاکتور جدید", "/orders/new", "filePlus", "orders.create"),
      ],
    },
    {
      caption: "تولید و انبار",
      entries: [
        link("تولید", "/production", "factory", "production.view"),
        link("موجودی انبارها", "/stock", "warehouse", "inventory.view"),
        link("مغایرت‌های دپو", "/stock/intake/depot/review", "warehouse", "inventory.view"),
        link("تأیید خروج دستی دپو", "/stock/exits/depot/review", "box", "inventory.view"),
        link("مغایرت ورود مواد اولیه", "/stock/intake/raw/review", "inbox", "inventory.view"),
        link("تأیید خروج مواد اولیه", "/stock/exits/raw/review", "box", "inventory.view"),
      ],
    },
    link("تعاریف و تنظیمات", "/admin/products", "gear", "catalog.products.read"),
    */
    {
      ...accounting,
      entries: [
        link("حساب‌های دریافتنی", "/finance#rec", undefined, "finance.view"),
        link("حساب‌های پرداختنی", "/finance#pay", undefined, "finance.view"),
        {
          disclosure: { id: "checks", label: "چک‌ها" },
          entries: [
            link("چک‌های دریافتنی", "/finance#rec-c", undefined, "finance.view"),
            link("چک‌های پرداختنی", "/finance#pay-c", undefined, "finance.view"),
          ],
        },
      ],
    },
  ],
  admin: [
    {
      caption: "کاربران",
      entries: [link("کاربران و دسترسی‌ها", "/admin/users", "user", "admin.users"), link("کارکنان", "/admin/staff", "users", "staff.manage")],
    },
    {
      caption: "اطلاعات پایه",
      entries: [
        products,
        materials,
        formula,
        customers,
        link("تأمین‌کننده‌ها و نمایندگی‌ها", "/admin/suppliers", "store", "catalog.suppliers.read"),
      ],
    },
    {
      caption: "تنظیمات",
      entries: [
        link("تنظیمات کالا", "/admin/product-settings", "gear", "catalog.products.read"),
        link("تنظیمات فروش", "/admin/sales-settings", "gear", "admin.settings"),
        link("تنظیمات سرنخ و پیگیری", "/admin/leadcols", "gear", "admin.lists"),
        link("سمت‌های مخاطبان", "/admin/contact-roles", "gear", "admin.lists"),
        link("شماره‌گذاری و کدها", "/admin/numbering", "gear", "admin.settings"),
      ],
    },
  ],
  finance: [
    {
      caption: "میز کار",
      entries: [home],
    },
    { ...salesCatalog, entries: [link("محصولات و مواد اولیه", "/admin/catalog", "box", "catalog.products.read"), customers, link("کارکنان", "/admin/staff", "users", "staff.manage")] },
    // dashboard.js:160 — بخش حسابداری بدون آیکن در زیرمنوها.
    {
      ...accounting,
      entries: [
        link("حساب‌های دریافتنی", "/finance#rec", undefined, "finance.view"),
        link("حساب‌های پرداختنی", "/finance#pay", undefined, "finance.view"),
        {
          disclosure: { id: "checks", label: "چک‌ها" },
          entries: [
            link("چک‌های دریافتنی", "/finance#rec-c", undefined, "finance.view"),
            link("چک‌های پرداختنی", "/finance#pay-c", undefined, "finance.view"),
          ],
        },
      ],
    },
    { entries: [link("هزینه‌ها", "/finance/expenses", "coins", "finance.view")] },
  ],
  sales: [{ caption: "میز کار", entries: [home, leads, quotes] }, salesCatalog],
  salesManager: [
    {
      caption: "میز کار",
      entries: [
        home,
        quotes,
        leads,
        link("گزارش‌گیری سرنخ‌ها", "/reports#leads", "chart", "reports.view"),
      ],
    },
    salesCatalog,
  ],
  production: [
    {
      entries: [
        link("میز کار", "/production/desk", "grid", "production.view"),
        link("سفارش‌ها", "/production/orders", "list", "orders.view"),
        link("ورود مواد اولیه", "/stock/intake/raw", "download", "inventory.view"),
        link("محصولات و مواد اولیه", "/admin/catalog", "box", "catalog.products.read"),
        link("خروج مواد اولیه", "/stock/exits/raw", "upload", "production.view"),
        { ...formula, label: "فرمولاسیون محصولات", href: "/production/formulation" },
      ],
    },
  ],
  depot: [
    {
      entries: [
        link("میز کار", "/stock/intake/depot", "grid", "inventory.view"),
        link("آماده‌سازی و تحویل", "/orders?bucket=fulfillment", "truck", "orders.view"),
        link("موجودی انبار", "/stock#depot", "warehouse", "inventory.view"),
        link("تنظیمات دپو", "/stock/locations", "gear", "inventory.moves"),
      ],
    },
  ],
};

export function panelHome(role: Role | undefined): string {
  if (role === "admin") return "/admin/users";
  if (role === "production") return "/production/desk";
  if (role === "depot") return "/stock/intake/depot";
  return "/";
}

export function visibleEntries(group: NavGroup, permissions: ReadonlySet<Permission>, isVisible: (href: string) => boolean = () => true): NavGroup {
  const entries = group.entries.flatMap<NavItem | NavGroup>((entry) => {
    if ("href" in entry)
      return isVisible(entry.href) && (!entry.permission || permissions.has(entry.permission)) ? [entry] : [];
    const nested = visibleEntries(entry, permissions, isVisible);
    return nested.entries.length ? [nested] : [];
  });
  return { ...group, entries };
}
