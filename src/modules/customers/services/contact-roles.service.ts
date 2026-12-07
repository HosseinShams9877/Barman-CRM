import type { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";

const defaults = ["مدیرعامل", "مالک / کارفرما", "مدیر خرید", "مدیر فروش", "مدیر پروژه", "معمار / طراح داخلی",
  "پیمانکار / مجری", "مسئول مالی", "حسابدار", "کارمند"];

export async function readContactRoles(db: Prisma.TransactionClient = prisma) {
  const list = await db.list.findUnique({ where: { key: "roles" }, select: { items: true } });
  return Array.isArray(list?.items) ? [...new Set(list.items.filter((item): item is string => typeof item === "string" && !!item))] : defaults;
}
