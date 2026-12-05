import type { Role } from "@core/permissions";

export const roleScopes: Readonly<Record<Role, readonly string[]>> = {
  depot: ["دپوی مرکزی", "دپوی شرق"],
  sales: ["پرونده‌های خودش"],
  salesManager: ["تمام پرونده‌های فروش"],
  finance: ["واحد مالی"],
  production: ["کارگاه تولید"],
  admin: ["کل سامانه"],
  management: ["کل سامانه"],
};
