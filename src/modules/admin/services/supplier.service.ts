import { Prisma, type Supplier } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { normalizePhone } from "@core/formatting";
import { getSettings } from "@modules/settings/services/settings.service";
import { issueDocumentNumber } from "@modules/settings/services/document-numbering.service";
import { defaultDocumentRules } from "@modules/settings/schemas/document-numbering.schema";

export const SUPPLIER_KINDS = ["raw", "agency"] as const;
export type SupplierKind = (typeof SUPPLIER_KINDS)[number];

export type SupplierAdminRow = {
  id: string;
  invoiceNumber?: string;
  name: string;
  kind: SupplierKind;
  phone: string;
  terms: string;
  items: string[];
  bank?: string;
  email?: string;
  address?: string;
  rev?: number;
  balance?: number;
};

type SupplierOption = { id: string; name: string; code: string };
export type SupplierCatalog = { items: SupplierAdminRow[]; options: Record<SupplierKind, SupplierOption[]> };

type SupplierInput = {
  name: string;
  kind: SupplierKind;
  phone?: string;
  terms?: string;
  items?: string[];
  bank?: string;
  email?: string;
  address?: string;
  rev?: number;
};

function toSupplierRow(supplier: Supplier, products: { id: string }[] = []): SupplierAdminRow {
  const items = Array.isArray(supplier.items) ? supplier.items.filter((item) => typeof item === "string") : [];
  return {
    id: supplier.id, invoiceNumber: supplier.invoiceNumber ?? undefined, name: supplier.name,
    kind: supplier.kind === "agency" ? "agency" : "raw", phone: supplier.phone, terms: supplier.terms,
    bank: supplier.bank, email: supplier.email, address: supplier.address, rev: supplier.rev,
    items: [...new Set([...items, ...products.map(({ id }) => id)])],
  };
}

export async function listAllSuppliers(): Promise<SupplierAdminRow[]> {
  const rows = await prisma.supplier.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { products: { where: { line: "agency" }, select: { id: true }, orderBy: { createdAt: "asc" } } },
  });
  return rows.map((row) => toSupplierRow(row, row.products));
}

async function supplierBalances() {
  const purchases = await prisma.buy.findMany({
    where: { supplierId: { not: null }, status: { notIn: ["cancel", "req", "draft"] } },
    select: {
      supplierId: true, items: { select: { qty: true, price: true } },
      cheques: { select: { amount: true } }, payments: { where: { void: false }, select: { amount: true } },
    },
  });
  const balances = new Map<string, number>();
  for (const purchase of purchases) {
    if (!purchase.supplierId) continue;
    const total = purchase.items.reduce((sum, item) => sum + item.qty * item.price, 0);
    const paid = [...purchase.cheques, ...purchase.payments].reduce((sum, payment) => sum + payment.amount, 0);
    balances.set(purchase.supplierId, (balances.get(purchase.supplierId) ?? 0) + Math.max(0, total - paid));
  }
  return balances;
}

export async function readSupplierCatalog(hideMoney: boolean): Promise<SupplierCatalog> {
  const select = { id: true, name: true, code: true } as const;
  const orderBy = [{ createdAt: "asc" }, { code: "asc" }] as const;
  const [items, raw, agency, balances] = await Promise.all([
    listAllSuppliers(),
    prisma.material.findMany({ select, orderBy: [...orderBy] }),
    prisma.product.findMany({ where: { line: "agency" }, select, orderBy: [...orderBy] }),
    hideMoney ? undefined : supplierBalances(),
  ]);
  return { items: balances ? items.map((row) => ({ ...row, balance: balances.get(row.id) ?? 0 })) : items, options: { raw, agency } };
}

async function checkedItems(db: Prisma.TransactionClient, kind: SupplierKind, selected: string[]) {
  const items = [...new Set(selected)];
  if (!items.length) return items;
  const id = { in: items };
  const count = kind === "raw" ? await db.material.count({ where: { id } }) : await db.product.count({ where: { id, line: "agency" } });
  if (count !== items.length) throw badRequest("اقلام قابل تأمین را بررسی کنید.");
  return items;
}

function supplierFields(input: SupplierInput) {
  return {
    name: input.name, kind: input.kind, phone: normalizePhone(input.phone), terms: input.terms ?? "",
    bank: input.bank, email: input.email, address: input.address,
  };
}

const staleSupplier = "اطلاعات در پنجره دیگری تغییر کرده است. فرم را دوباره باز کنید.";

async function saveTransaction<T>(work: (db: Prisma.TransactionClient) => Promise<T>) {
  try {
    return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2025", "P2034"].includes(error.code)) throw conflict(staleSupplier);
    throw error;
  }
}

export async function createSupplier(input: SupplierInput): Promise<SupplierAdminRow> {
  const { invoiceNumbering } = await getSettings();
  return saveTransaction(async (db) => {
    const items = await checkedItems(db, input.kind, input.items ?? []);
    const invoiceNumber = await issueDocumentNumber(db, input.kind === "agency" ? "agency" : "supplier", invoiceNumbering ?? defaultDocumentRules);
    const ts = Date.now();
    return toSupplierRow(await db.supplier.create({
      data: { ...supplierFields(input), invoiceNumber, items, createdAt: ts, updatedAt: ts },
    }));
  });
}

export async function updateSupplier(id: string, input: SupplierInput): Promise<SupplierAdminRow> {
  return saveTransaction(async (db) => {
    const existing = await db.supplier.findUnique({
      where: { id }, include: { products: { select: { id: true } }, _count: { select: { buys: true } } },
    });
    if (!existing) throw notFound("تأمین‌کننده پیدا نشد.");
    if (input.rev !== undefined && input.rev !== existing.rev) throw conflict(staleSupplier);
    const kindChanged = input.kind !== existing.kind;
    if (kindChanged && (existing.products.length || existing._count.buys)) {
      throw conflict("نوع تأمین‌کننده دارای سابقه یا محصول مرتبط قابل تغییر نیست.");
    }
    const items = input.items === undefined ? (kindChanged ? [] : undefined) : await checkedItems(db, input.kind, input.items);
    if (items && existing.products.some((product) => !items.includes(product.id))) {
      throw conflict("اقلامی که این نمایندگی تأمین‌کنندهٔ اصلی آن‌هاست باید در فهرست بمانند.");
    }
    const updated = await db.supplier.update({
      where: { id }, data: { ...supplierFields(input), items, updatedAt: Date.now(), rev: { increment: 1 } },
    });
    return toSupplierRow(updated, existing.products);
  });
}
