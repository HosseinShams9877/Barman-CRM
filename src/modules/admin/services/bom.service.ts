/**
 * سرویس فرمول تولید (BOM) — PHASE_07 §۵.
 *
 * قوانین کسب‌وکار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - هر ردیف BOM: یک ماده + مقدار مصرف به ازای یک واحد محصول
 *    (admin.js:73 — `b.m` و `b.q`).
 *  - ذخیره کامل (PUT) — ردیف‌های قبلی حذف و فهرست جدید نوشته می‌شود
 *    (admin.js:173 — `p.bom = [...]`).
 *  - مواد تکراری در یک فرمول مجاز نیستند (unique در طرح داده).
 *  - ویرایش BOM روی محاسبه مصرف فاز ۵ تأثیر مستقیم دارد
 *    (دروازه خروج ۲ PHASE_07).
 */
import { prisma } from "@core/database/client";
import { Prisma } from "@prisma/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { formulaInputQuantity, formulaUnits, quantityInMaterialUnit } from "../lib/bom";
import type { BomSaveInput } from "../schemas/catalog.schema";

/** ردیف BOM با اطلاعات ماده برای نمایش. */
export type BomRow = {
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  qty: number;
  inputQty: number;
  inputUnit: string;
  /** هزینه این ردیف — فقط برای نقش‌های دارای money.view. */
  cost?: number;
};

/** فرمول یک محصول با خلاصه هزینه. */
export type BomResult = {
  productId: string;
  productName: string;
  productUnit: string;
  version: number;
  items: BomRow[];
  /** جمع هزینه مواد هر واحد — فقط برای نقش‌های دارای money.view. */
  totalCost?: number;
};

/** خواندن فرمول یک محصول با مواد آن. */
export async function getBom(productId: string, hideMoney: boolean): Promise<BomResult> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { bom: { include: { material: true }, orderBy: [{ position: "asc" }, { id: "asc" }] } },
  });
  if (!product) throw notFound("محصول پیدا نشد.");

  const items: BomRow[] = product.bom.map((b) => ({
    materialId: b.materialId,
    materialCode: b.material.code,
    materialName: b.material.name,
    unit: b.material.unit,
    qty: b.qty,
    inputQty: b.inputQty ?? b.qty,
    inputUnit: b.inputUnit ?? b.material.unit,
    ...(hideMoney ? {} : { cost: Math.round(b.material.price * b.qty) }),
  }));

  return {
    productId: product.id,
    productName: product.name,
    productUnit: product.unit,
    version: product.bomVersion,
    items,
    ...(hideMoney
      ? {}
      : { totalCost: Math.round(items.reduce((s, i) => s + (i.cost ?? 0), 0)) }),
  };
}

/**
 * ذخیره کامل فرمول — جایگزینی همه ردیف‌ها در یک تراکنش.
 *
 * مواد تکراری رد می‌شوند (محدودیت unique در طرح داده).
 */
export async function saveBom(productId: string, input: BomSaveInput, hideMoney = false): Promise<BomResult> {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw notFound("محصول پیدا نشد.");
  if (product.line === "agency") throw badRequest("فرمول فقط برای محصول تولیدی قابل ثبت است.");
  const changed = "فرمول تغییر کرده است. دوباره باز کنید.";
  if (input.version !== undefined && input.version !== product.bomVersion) throw conflict(changed);

  const ids = input.items.map((i) => i.materialId);
  if (new Set(ids).size !== ids.length) {
    throw conflict("یک ماده نمی‌تواند دو بار در یک فرمول باشد.");
  }
  if (!ids.length) throw badRequest("مواد بدون تکرار و مقدار مثبت را وارد کنید.");

  const materials = await prisma.material.findMany({ where: { id: { in: ids } } });
  if (materials.length !== ids.length) {
    throw notFound("یکی از مواد انتخاب‌شده وجود ندارد.");
  }
  const unitsByMaterial = new Map(materials.map(({ id, unit }) => [id, unit]));
  const lines = input.items.map((item, position) => {
    const line = { productId, materialId: item.materialId, position };
    if ("qty" in item) return { ...line, qty: item.qty };
    const unit = unitsByMaterial.get(item.materialId);
    if (!unit || !formulaUnits(unit).includes(item.inputUnit)) throw badRequest("واحد ماده اولیه معتبر نیست.");
    const qty = quantityInMaterialUnit(formulaInputQuantity(String(item.inputQty)), item.inputUnit, unit);
    if (!Number.isFinite(qty) || qty <= 0) throw badRequest("مواد بدون تکرار و مقدار مثبت را وارد کنید.");
    return { ...line, inputQty: item.inputQty, inputUnit: item.inputUnit, qty };
  });

  try {
    await prisma.$transaction([
      prisma.product.update({
        where: { id: productId, bomVersion: input.version, line: "prod" },
        data: { updatedAt: Date.now(), rev: { increment: 1 }, bomVersion: { increment: 1 } },
      }),
      prisma.bomItem.deleteMany({ where: { productId } }),
      prisma.bomItem.createMany({ data: lines }),
    ]);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw conflict(changed);
    throw error;
  }

  return getBom(productId, hideMoney);
}
