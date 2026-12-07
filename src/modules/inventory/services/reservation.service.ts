/**
 * سرویس رزرو موجودی — فعال‌سازی Q-04 با تأیید مالک (فاز ۹).
 *
 * منبع قوانین Demo (CLAUDE.md §۱۳ — هیچ قانونی اختراع نمی‌شود):
 *  - `reserved(item, exceptOrder)` — مجموع `o.resv[item]` سفارش‌های باز
 *    (app/core.js:207-211): سفارش‌های cancelled/closed و سفارست مستثنی
 *    شمرده نمی‌شوند. رزروهای فعال در جدول `reservations` فقط برای
 *    سفارش‌های باز هستند (آزادسازی = حذف ردیف — معادل `o.resv = {}`).
 *  - `freeQty(item, exceptOrder)` = max(0, onHand("depot", item) − reserved)
 *    (app/core.js:213).
 *  - قطعی‌سازی: `take = min(freeQty, qty)` برای هر قلم (app/order.js:460-463).
 *  - دریافت بار از تولید: رزرو به مقدار دریافتی اضافه می‌شود
 *    (app/order.js:752-753).
 *  - قبول در انبار دپو: اگر رزرو کمتر از مقدار سفارش باشد، تا مقدار
 *    کامل تکمیل می‌شود (app/order.js:759).
 *  - تحویل به مشتری (order.js:575) و لغو سفارش: رزرو آزاد می‌شود.
 *
 * موجودی واقعی همچنان فقط از `moves` محاسبه می‌شود (CD-08) — رزرو
 * جدا از موجودی انبار است و هیچ فیلد موجودی ذخیره نمی‌کند.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@core/database/client";

/** کلاینت تراکنش یا کلاینت معمولی — هر دو کوئری‌های یکسانی قبول می‌کنند. */
type Db = Prisma.TransactionClient | PrismaClient;

/** نقشه رزروهای فعال: کلید productId → مجموع مقدار رزروشده. */
export type ReservedMap = Record<string, number>;

/**
 * مجموع رزروهای فعال همه سفارش‌ها برای هر محصول — معادل محاسبه
 * `reserved` در Demo (app/core.js:207) به‌صورت تجمعی در دیتابیس.
 *
 * سفارش‌های `cancelled`/`done` هرگز رزرو فعال ندارند (آزادسازی ردیف‌ها
 * در زمان تحویل/لغو آن‌ها را حذف می‌کند)، بنابراین هیچ فیلتر وضعیت لازم نیست.
 *
 * @param exceptOrderId سفارشی که باید از محاسبه مستثنی شود (معادل
 *   پارامتر `exceptOrder` در Demo — برای ویرایش/بردرسب سفارش جاری).
 */
export async function computeReservedMap(exceptOrderId?: string, db: Db = prisma): Promise<ReservedMap> {
  const [groups, exits] = await Promise.all([
    db.reservation.groupBy({
      by: ["productId"],
      ...(exceptOrderId ? { where: { orderId: { not: exceptOrderId } } } : {}),
      _sum: { qty: true },
    }),
    db.stockExitLine.groupBy({
      by: ["itemId"],
      where: { exit: { warehouse: "depot", status: "approved" } },
      _sum: { qty: true },
    }),
  ]);
  const map: ReservedMap = {};
  for (const g of groups) {
    map[g.productId] = g._sum.qty ?? 0;
  }
  for (const g of exits) map[g.itemId] = (map[g.itemId] ?? 0) + (g._sum.qty ?? 0);
  return map;
}

/**
 * رزرو فعال یک محصول — `reservedQty` واقعی (نسخه قبلی فاز ۵ همیشه صفر
 * برمی‌گرداند چون Q-04 معوق بود). نقشه از `computeReservedMap` ساخته
 * می‌شود تا چند فراخوانی در یک صفحه تنها یک کوئری داشته باشند.
 */
export function reservedOf(map: ReservedMap, productId: string): number {
  return map[productId] ?? 0;
}

/**
 * موجودی آزاد یک محصول در انبار دپو — `freeQty` در Demo
 * (app/core.js:213): max(0, onHand − reserved).
 */
export function freeQtyOfStock(onHand: number, reserved: number): number {
  return Math.max(0, onHand - reserved);
}

/**
 * افزودن رزرو به یک سفارش — معادل `o.resv[pid] = (o.resv[pid]||0) + n`
 * در Demo (order.js:463/753). ردیف یکتا (orderId, productId) با upsert
 * به‌روزرسانی می‌شود تا رزروهای تکراری شمرده نشوند.
 */
export async function addReservation(
  db: Db,
  orderId: string,
  productId: string,
  qty: number,
  now: number,
): Promise<void> {
  if (!(qty > 0)) return;
  const existing = await db.reservation.findUnique({
    where: { orderId_productId: { orderId, productId } },
    select: { qty: true },
  });
  await db.reservation.upsert({
    where: { orderId_productId: { orderId, productId } },
    create: { orderId, productId, qty, createdAt: now },
    update: { qty: (existing?.qty ?? 0) + qty },
  });
}

/**
 * جایگزینی کامل رزروهای یک سفارش — معادل `o.resv = resv` در زمان
 * قطعی‌سازی (order.js:462): ابتدا همه ردیف‌ها حذف، سپس مقادیر جدید.
 */
export async function setOrderReservations(
  db: Db,
  orderId: string,
  reservations: { productId: string; qty: number }[],
  now: number,
): Promise<void> {
  await db.reservation.deleteMany({ where: { orderId } });
  for (const r of reservations) {
    if (!(r.qty > 0)) continue;
    await db.reservation.create({
      data: { orderId, productId: r.productId, qty: r.qty, createdAt: now },
    });
  }
}

/**
 * آزادسازی رزروهای یک سفارش — معادل `o.resv = {}` در زمان تحویل
 * (order.js:575) یا لغو سفارش. موجودی انبار با حرکت `sale` جداگانه
 * کم می‌شود (CD-08).
 */
export async function releaseReservations(db: Db, orderId: string): Promise<void> {
  await db.reservation.deleteMany({ where: { orderId } });
}

/** رزروهای فعال یک سفارش — برای نمایش ستون «رزرو برای این سفارش». */
export async function reservationsOfOrder(orderId: string): Promise<ReservedMap> {
  const rows = await prisma.reservation.findMany({
    where: { orderId },
    select: { productId: true, qty: true },
  });
  const map: ReservedMap = {};
  for (const r of rows) map[r.productId] = r.qty;
  return map;
}
