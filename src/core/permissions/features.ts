import type { Role } from "./matrix";

export const featureGroups = {
  "فروش و مشتریان": {
    "path:leads": "سرنخ‌ها و پیگیری‌ها", "path:lead-report": "گزارش سرنخ‌ها", "path:invoices": "پیش‌فاکتورها و فاکتورها",
    "path:customers": "مشتریان", quoteCreate: "ثبت پیش‌فاکتور",
  },
  "محصولات و تولید": {
    "path:products": "محصولات", "path:product-formulation": "فرمول تولید", "path:production-orders": "سفارش‌های تولید",
    "path:production-products": "محصولات تولید", "path:stock-production": "موجودی تولید", "path:raw-receiving": "ورود مواد اولیه", "path:raw-exits": "خروج مواد اولیه",
  },
  "خرید و مالی": {
    "path:purchases": "خریدها", "path:accounting": "حسابداری", "path:expenses": "هزینه‌ها", "path:staff": "کارکنان و سمت‌ها", "path:sales-finance": "پیگیری مالی فروش",
  },
  "دپو و تنظیمات": {
    "path:depot": "پنل دپو", "view:formula": "فرمول تولید ادمین", "view:materials": "مواد اولیه ادمین", "view:suppliers": "تأمین‌کننده‌ها و نمایندگی‌ها",
    "view:users": "کاربران و دسترسی‌ها", "view:sales-settings": "تنظیمات فروش", "view:lead-settings": "تنظیمات سرنخ و پیگیری", "view:contact-roles": "سمت‌های مخاطبان",
    "view:product-settings": "تنظیمات کالا", "view:invoice-numbering": "شماره‌گذاری فاکتورها",
  },
} as const;

type Keys<T> = T extends unknown ? keyof T : never;
export type Feature = Keys<(typeof featureGroups)[keyof typeof featureGroups]>;
export type FeatureOverrides = Partial<Record<Feature, boolean>>;
export const features = Object.values(featureGroups).flatMap((group) => Object.keys(group)) as Feature[];

export const defaultFeatures: Readonly<Record<Role, readonly Feature[]>> = {
  sales: ["path:leads", "path:invoices", "path:products", "path:customers", "path:sales-finance", "quoteCreate"],
  salesManager: ["path:leads", "path:lead-report", "path:invoices", "path:products", "path:customers", "path:sales-finance", "quoteCreate"],
  management: ["path:invoices", "path:products", "view:product-settings", "path:purchases", "path:depot", "path:raw-exits", "path:accounting", "quoteCreate"],
  finance: ["path:products", "path:customers", "path:staff", "path:accounting", "path:expenses", "path:invoices", "quoteCreate"],
  production: ["path:product-formulation", "path:production-orders", "path:production-products", "path:stock-production", "path:raw-receiving", "path:raw-exits"],
  depot: ["path:depot"],
  admin: ["path:products", "path:customers", "path:staff", "view:formula", "view:materials", "view:suppliers", "view:users", "view:sales-settings", "view:lead-settings", "view:contact-roles", "view:product-settings", "view:invoice-numbering"],
};

export function storedFeatures(value: unknown): Feature[] | undefined {
  return Array.isArray(value) ? features.filter((feature) => value.includes(feature)) : undefined;
}

export function storedOverrides(value: unknown): FeatureOverrides {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const fields = value as Record<string, unknown>;
  return Object.fromEntries(features.filter((key) => typeof fields[key] === "boolean").map((key) => [key, fields[key]]));
}

const routes: Record<string, Feature> = {
  "/leads": "path:leads", "/customers": "path:customers", "/orders": "path:invoices", "/invoices": "path:invoices", "/orders/new": "quoteCreate",
  "/admin/products": "path:products", "/admin/catalog": "path:products", "/production/formulation": "path:product-formulation",
  "/production/orders": "path:production-orders", "/production/desk": "path:production-orders",
  "/stock/intake/raw": "path:raw-receiving", "/stock/exits/raw": "path:raw-exits", "/stock/intake/depot": "path:depot", "/stock/exits/depot": "path:depot",
  "/buys": "path:purchases", "/finance": "path:accounting", "/finance/expenses": "path:expenses", "/admin/staff": "path:staff",
  "/admin/bom": "view:formula", "/admin/materials": "view:materials", "/admin/suppliers": "view:suppliers", "/admin/users": "view:users",
  "/admin/sales-settings": "view:sales-settings", "/admin/leadcols": "view:lead-settings", "/admin/contact-roles": "view:contact-roles",
  "/admin/product-settings": "view:product-settings", "/admin/numbering": "view:invoice-numbering",
};

export function featureForRoute(pathname: string, role?: Role): Feature | undefined {
  if (pathname === "/stock" && role === "production") return "path:stock-production";
  if (pathname === "/stock" && (role === "depot" || role === "management")) return "path:depot";
  return routes[pathname] ?? Object.entries(routes).find(([route]) => pathname.startsWith(route + "/"))?.[1];
}
