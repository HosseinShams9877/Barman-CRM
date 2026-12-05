/**
 * سرویس کاتالوگ محصول/ماده — مدیریت کاتالوگ (PHASE_07 §۵).
 *
 * قوانین کسب‌وکار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - کد محصول/ماده یکتاست؛ تکرار رد می‌شود (admin.js:43/62).
 *  - ویرایش محصول همه فیلدها را بازنویسی می‌کند (admin.js:45-46).
 *  - `rev` در هر به‌روزرسانی یک واحد افزایش می‌یابد (R-06).
 *  - قیمت برای نقش‌های فاقد money.view فیلتر می‌شود (R-32 / CD-05).
 *  - nonMoney: نقش‌های production/depot قیمت می‌بینند؟ خیر — قانون Demo:
 *    `OPS = X.noMoney(R)` در admin.js برای محصولات قیمت را فیلتر نمی‌کرد
 *    (admin.js:28 money(p.price) بدون شرط)، ولی ماتریس هدف (CD-05/R-32)
 *    در سرور اجرا می‌شود و قیمت را برای نقش‌های فاقد money.view حذف می‌کند.
 */
import { prisma } from "@core/database/client";
import { Prisma } from "@prisma/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { toEnDigits } from "@core/formatting";
import { computeOnHand } from "@modules/inventory/services/stock.service";
import { computeReservedMap, freeQtyOfStock } from "@modules/inventory/services/reservation.service";
import { productFieldDefinitions, productVariants, productCustomFields, type ProductVariant } from "../schemas/catalog.schema";
import type { ProductSaveInput, MaterialSaveInput } from "../schemas/catalog.schema";

/** محصول ذخیره‌شده — شکل امنِ JSON (BigInt → number — CD-07). */
export type ProductSaved = {
  id: string;
  code: string;
  name: string;
  line: string;
  category: string;
  unit: string;
  price: number;
  days: number;
  active: boolean;
  supplierId: string | null;
  colors: string[];
  brand?: string;
  specs?: string;
  customFields?: Record<string, string>;
  rev?: number;
};

/** ماده ذخیره‌شده — شکل امنِ JSON. */
export type MaterialSaved = {
  id: string;
  code: string;
  name: string;
  unit: string;
  price: number;
  min: number;
};

function toProductSaved(p: {
  id: string;
  code: string;
  name: string;
  line: string;
  category: string;
  unit: string;
  price: number;
  days: number;
  active: boolean;
  supplierId: string | null;
  colors: unknown;
  brand?: string;
  specs?: string;
  customFields?: unknown;
  rev?: number;
}): ProductSaved {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    line: p.line,
    category: p.category,
    unit: p.unit,
    price: p.price,
    days: p.days,
    active: p.active,
    supplierId: p.supplierId,
    colors: Array.isArray(p.colors) ? (p.colors as string[]) : [],
    brand: p.brand ?? "",
    specs: p.specs ?? "",
    customFields: productCustomFields.safeParse(p.customFields).data ?? {},
    rev: p.rev,
  };
}

/** ردیف محصول برای فهرست مدیریت — با هزینه مواد هر واحد. */
export type ProductAdminRow = {
  id: string;
  code: string;
  name: string;
  line: string;
  category: string;
  unit: string;
  days: number;
  active: boolean;
  supplierId: string | null;
  colors: string[];
  brand?: string;
  specs?: string;
  customFields?: Record<string, string>;
  variants?: ProductVariant[];
  rev?: number;
  bomVersion?: number;
  createdAt?: number;
  bom: { materialId: string; qty: number }[];
  /** هزینه مواد هر واحد — فقط برای نقش‌های دارای money.view. */
  bomCost?: number;
  price?: number;
};

/** ردیف ماده برای فهرست مدیریت. */
export type MaterialAdminRow = {
  id: string;
  code: string;
  name: string;
  unit: string;
  min: number;
  createdAt?: number;
  rev?: number;
  price?: number;
};

const now = () => Date.now();

/** همه محصولات (فعال و غیرفعال) برای مدیریت — admin.js:24 (بدون فیلتر active). */
export async function listProducts(hideMoney: boolean, catalogOrder = false): Promise<ProductAdminRow[]> {
  const rows = await prisma.product.findMany({
    orderBy: catalogOrder ? [{ createdAt: "asc" }, { code: "asc" }] : [{ name: "asc" }],
    include: { bom: { select: { materialId: true, qty: true } } },
  });
  const prices = await prisma.material.findMany({ select: { id: true, price: true } });
  const priceMap = new Map(prices.map((m) => [m.id, m.price]));

  return rows.map((p) => {
    const bomCost = p.bom.reduce((sum, b) => sum + Math.round((priceMap.get(b.materialId) ?? 0) * b.qty / 10) * 10, 0);
    const { price, ...product } = toProductSaved(p);
    const variants = productVariants.safeParse(p.variants).data ?? [];
    return {
      ...product,
      bomVersion: p.bomVersion,
      createdAt: Number(p.createdAt ?? 0),
      variants: hideMoney ? variants.map(({ price: _price, ...variant }) => variant) : variants,
      bom: p.bom.map((b) => ({ materialId: b.materialId, qty: b.qty })),
      ...(hideMoney ? {} : { price, bomCost: Math.round(bomCost) }),
    };
  });
}

/** همه مواد برای مدیریت. */
export async function listMaterials(hideMoney: boolean): Promise<MaterialAdminRow[]> {
  const rows = await prisma.material.findMany({ orderBy: [{ name: "asc" }] });
  return rows.map((m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
    unit: m.unit,
    min: m.min,
    createdAt: Number(m.createdAt ?? 0),
    rev: m.rev,
    ...(hideMoney ? {} : { price: m.price }),
  }));
}

export const PRODUCT_FIELDS_KEY = "productFields";
const definitions = async (db: Prisma.TransactionClient) => {
  const row = await db.list.findUnique({ where: { key: PRODUCT_FIELDS_KEY }, select: { items: true } });
  return productFieldDefinitions.safeParse(row?.items).data ?? [];
};

export async function readProductCatalog(hideMoney: boolean, canEdit: boolean) {
  const [items, fields, onHand, reserved, suppliers] = await Promise.all([
    listProducts(hideMoney, true), definitions(prisma), computeOnHand(), computeReservedMap(),
    canEdit ? prisma.supplier.findMany({ where: { kind: "agency" }, select: { id: true, name: true }, orderBy: { createdAt: "asc" } }) : [],
  ]);
  const stock = Object.fromEntries(Object.entries(onHand).flatMap(([key, qty]) => {
    if (!key.startsWith("depot|")) return [];
    const id = key.slice("depot|".length);
    return [[id, freeQtyOfStock(qty, reserved[id] ?? 0)]];
  }));
  return { items, fields, stock, suppliers };
}
export type ProductCatalogResult = Awaited<ReturnType<typeof readProductCatalog>>;

async function validatedCustomFields(db: Prisma.TransactionClient, input: ProductSaveInput, previous?: unknown) {
  if (!input.customFields) return undefined;
  const saved = productCustomFields.safeParse(previous).data ?? {};
  const allowed = (await definitions(db)).filter(({ line }) => line === "all" || line === input.line);
  const submitted = Object.fromEntries(allowed.flatMap((field) => {
    const value = input.customFields?.[field.id];
    if (value === undefined) return [];
    const normalized = field.kind === "number" ? toEnDigits(value) : value;
    if (field.kind === "number" && normalized && !/^-?\d+(?:\.\d+)?$/.test(normalized)) {
      throw badRequest("مقادیر عددی مشخصات را بررسی کنید.");
    }
    if (field.kind === "choice" && normalized && !field.choices.includes(normalized) && normalized !== saved[field.id]) {
      throw badRequest("گزینهٔ مشخصات معتبر نیست.");
    }
    return [[field.id, normalized]];
  }));
  return { ...saved, ...submitted };
}

async function updateSupplierItems(db: Prisma.TransactionClient, supplierId: string | null, productId: string) {
  if (!supplierId) return;
  const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier || supplier.kind !== "agency") throw badRequest("نمایندگی تأمین‌کننده را انتخاب کنید.");
  const items = Array.isArray(supplier.items) ? supplier.items : [];
  if (!items.includes(productId)) await db.supplier.update({
    where: { id: supplier.id },
    data: { items: [...items, productId], updatedAt: now(), rev: { increment: 1 } },
  });
}

async function catalogTransaction<T>(work: (db: Prisma.TransactionClient) => Promise<T>, duplicateCode = "این کد برای محصول دیگری است.") {
  try {
    return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw conflict(duplicateCode);
      if (error.code === "P2025" || error.code === "P2034") throw conflict("اطلاعات تغییر کرده است. فرم را دوباره باز کنید.");
    }
    throw error;
  }
}

/** ایجاد محصول — کد یکتا (admin.js:43). */
export async function createProduct(input: ProductSaveInput): Promise<ProductSaved> {
  return catalogTransaction(async (db) => {
  const dup = await db.product.findUnique({ where: { code: input.code } });
  if (dup) throw conflict("این کد برای محصول دیگری است.");
  const supplierId = input.line === "agency" ? input.supplierId ?? null : null;
  if (input.line === "agency" && !supplierId) throw badRequest("نمایندگی تأمین‌کننده را انتخاب کنید.");

  const created = await db.product.create({
    data: {
      code: input.code,
      name: input.name,
      line: input.line,
      category: input.category,
      unit: input.unit,
      price: input.price,
      colors: input.colors,
      days: input.days,
      supplierId: null,
      brand: input.brand,
      specs: input.specs,
      customFields: await validatedCustomFields(db, input),
      active: input.active,
      createdAt: now(),
      updatedAt: now(),
    },
  });
  if (supplierId) {
    await updateSupplierItems(db, supplierId, created.id);
    return toProductSaved(await db.product.update({ where: { id: created.id }, data: { supplierId } }));
  }
  return toProductSaved(created);
  });
}

/** ویرایش محصول — بازنویسی همه فیلدها (admin.js:45-46). */
export async function updateProduct(id: string, input: ProductSaveInput): Promise<ProductSaved> {
  return catalogTransaction(async (db) => {
  const existing = await db.product.findUnique({ where: { id } });
  if (!existing) throw notFound("محصول پیدا نشد.");
  if (input.rev !== undefined && input.rev !== existing.rev) throw conflict("اطلاعات در پنجره دیگری تغییر کرده است. فرم را دوباره باز کنید.");

  if (input.code !== existing.code) {
    const dup = await db.product.findUnique({ where: { code: input.code } });
    if (dup) throw conflict("این کد برای محصول دیگری است.");
  }

  const supplierId = input.line === "agency" ? (input.supplierId === undefined ? existing.supplierId : input.supplierId) : null;
  if (input.line === "agency" && !supplierId && (existing.line !== "agency" || existing.supplierId)) {
    throw badRequest("نمایندگی تأمین‌کننده را انتخاب کنید.");
  }
  if (input.line !== existing.line || input.unit !== existing.unit) {
    const references = await Promise.all([
      db.move.findFirst({ where: { item: id }, select: { id: true } }),
      db.orderItem.findFirst({ where: { productId: id }, select: { id: true } }),
      db.buyItem.findFirst({ where: { productId: id }, select: { id: true } }),
      db.bomItem.findFirst({ where: { productId: id }, select: { productId: true } }),
    ]);
    if (references.some(Boolean)) throw conflict("نوع و واحد محصول دارای سابقه قابل تغییر نیست.");
  }
  await updateSupplierItems(db, supplierId, id);
  const updated = await db.product.update({
    where: { id },
    data: {
      code: input.code,
      name: input.name,
      line: input.line,
      category: input.category,
      unit: input.unit,
      price: input.price,
      colors: input.colors,
      days: input.line === "prod" ? input.days : existing.days,
      supplierId,
      brand: input.brand,
      specs: input.specs,
      customFields: await validatedCustomFields(db, input, existing.customFields),
      active: input.active,
      updatedAt: now(),
      rev: { increment: 1 },
    },
  });
  return toProductSaved(updated);
  });
}

/** ایجاد ماده — کد یکتا (admin.js:62). */
export async function createMaterial(input: MaterialSaveInput): Promise<MaterialSaved> {
  return catalogTransaction(async (db) => {
  const dup = await db.material.findUnique({ where: { code: input.code } });
  if (dup) throw conflict("این کد تکراری است.");

  const created = await db.material.create({
    data: {
      code: input.code,
      name: input.name,
      unit: input.unit,
      price: input.price,
      min: input.min,
      createdAt: now(),
      updatedAt: now(),
    },
  });
  return {
    id: created.id,
    code: created.code,
    name: created.name,
    unit: created.unit,
    price: created.price,
    min: created.min,
  };
  }, "این کد تکراری است.");
}

/** ویرایش ماده. */
export async function updateMaterial(id: string, input: MaterialSaveInput): Promise<MaterialSaved> {
  return catalogTransaction(async (db) => {
  const existing = await db.material.findUnique({ where: { id } });
  if (!existing) throw notFound("ماده اولیه پیدا نشد.");
  if (input.rev !== undefined && input.rev !== existing.rev) throw conflict("اطلاعات در پنجره دیگری تغییر کرده است. فرم را دوباره باز کنید.");

  if (input.code !== existing.code) {
    const dup = await db.material.findUnique({ where: { code: input.code } });
    if (dup) throw conflict("این کد تکراری است.");
  }

  if (input.unit !== existing.unit) {
    const references = await Promise.all([
      db.move.findFirst({ where: { item: id }, select: { id: true } }),
      db.bomItem.findFirst({ where: { materialId: id }, select: { id: true } }),
      db.buyItem.findFirst({ where: { materialId: id }, select: { id: true } }),
    ]);
    if (references.some(Boolean)) throw conflict("واحد ماده دارای سابقه قابل تغییر نیست");
  }
  const updated = await db.material.update({
    where: { id },
    data: {
      code: input.code,
      name: input.name,
      unit: input.unit,
      price: input.price,
      min: input.min,
      updatedAt: now(),
      rev: { increment: 1 },
    },
  });
  return {
    id: updated.id,
    code: updated.code,
    name: updated.name,
    unit: updated.unit,
    price: updated.price,
    min: updated.min,
  };
  }, "این کد تکراری است.");
}
