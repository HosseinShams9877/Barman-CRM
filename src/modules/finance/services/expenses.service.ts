import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { instantToJalaliIso } from "@core/calendar";
import { pettyFunds, receiptTypes, type ExpenseFilters, type ExpenseInput, type ExpenseRow, type PettyChargeInput, type PettyRow } from "../schemas/expenses.schema";

const fields = { id: true, title: true, category: true, date: true, amount: true, method: true, reference: true, note: true, receiptName: true } as const;
const PAGE_SIZE = 10;
const MAX_RECEIPT_BYTES = 1024 * 1024;

export async function listOtherExpenses(filters: ExpenseFilters) {
  if (filters.from && filters.to && filters.from > filters.to) throw badRequest("تاریخ پایان قبل از تاریخ شروع است.");
  const where: Prisma.OtherExpenseWhereInput = {
    date: { gte: filters.from, lte: filters.to }, category: filters.category, title: filters.q ? { contains: filters.q } : undefined,
  };
  const [summary, entries] = await Promise.all([
    prisma.otherExpense.aggregate({ where, _sum: { amount: true }, _count: { _all: true } }),
    prisma.otherExpense.findMany({ where, select: fields, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  return { items: entries as ExpenseRow[], count: summary._count._all, sum: summary._sum.amount ?? 0, pageSize: PAGE_SIZE };
}

async function receiptFields(file?: File) {
  if (!file || file.size === 0) return {};
  if (file.size > MAX_RECEIPT_BYTES || !receiptTypes.some((type) => type === file.type)) {
    throw badRequest("رسید باید PDF یا تصویر PNG، JPEG یا WebP و حداکثر ۱ مگابایت باشد.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const prefix = (values: number[], offset = 0) => values.every((value, index) => bytes[index + offset] === value);
  const matches = file.type === "application/pdf" ? prefix([37,80,68,70,45])
    : file.type === "image/jpeg" ? prefix([255,216,255])
      : file.type === "image/png" ? prefix([137,80,78,71,13,10,26,10])
        : prefix([82,73,70,70]) && prefix([87,69,66,80], 8);
  if (!matches) throw badRequest("محتوای رسید با قالب انتخاب‌شده مطابقت ندارد.");
  return { receiptName: file.name.slice(0, 180), receiptType: file.type, receipt: bytes };
}

export async function createOtherExpense(input: ExpenseInput, actor: string, file?: File) {
  const receipt = await receiptFields(file);
  return prisma.$transaction(async (db) => {
    const createdAt = BigInt(Date.now());
    const expense = await db.otherExpense.create({ data: { ...input, ...receipt, createdAt }, select: fields });
    await db.txn.create({ data: {
      id: "expense-" + expense.id, amount: input.amount, at: input.date, direction: "expense", kind: "هزینه — " + input.category,
      who: input.title, note: input.note, byUserId: actor, createdAt,
    } });
    return expense;
  });
}

export async function getExpenseReceipt(id: string) {
  const record = await prisma.otherExpense.findUnique({ where: { id }, select: { receipt: true, receiptName: true, receiptType: true } });
  if (!record?.receipt || !record.receiptName || !record.receiptType) throw notFound("رسید هزینه پیدا نشد.");
  return { name: record.receiptName, type: record.receiptType, data: record.receipt };
}

function pettyRow(row: { fund: string; createdAt: bigint } & Omit<PettyRow, "date" | "fund">): PettyRow {
  const { createdAt, fund, ...rest } = row;
  return { ...rest, fund: fund as keyof typeof pettyFunds, date: instantToJalaliIso(Number(createdAt)) };
}

export async function listPettyCharges() {
  const rows = await prisma.pettyCashCharge.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return { items: rows.map(pettyRow) };
}

export async function chargePettyCash(input: PettyChargeInput, actor: string) {
  try {
    return await prisma.$transaction(async (db) => {
      const previous = await db.pettyCashCharge.findFirst({ where: { fund: input.fund }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      if ((previous?.id ?? null) !== input.previousId) throw conflict("تنخواه شارژ شده است. ماندهٔ جدید را بررسی کنید.");
      const previousBalance = previous?.balance ?? 0;
      const expense = previousBalance - input.actual;
      const balance = input.actual + input.topup;
      if (expense < 0 || balance > 2147483647) throw badRequest("ماندهٔ واقعی یا مبلغ شارژ معتبر نیست.");
      const createdAt = BigInt(Date.now());
      const row = await db.pettyCashCharge.create({ data: { ...input, previousBalance, expense, balance, createdAt } });
      if (expense > 0) await db.txn.create({ data: {
        id: "petty-" + row.id, kind: "هزینه — تنخواه", direction: "expense", amount: expense, at: instantToJalaliIso(Number(createdAt)),
        who: pettyFunds[input.fund].name, note: "هزینهٔ تنخواه بین دو شارژ", byUserId: actor, createdAt,
      } });
      return pettyRow(row);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw conflict("تنخواه تغییر کرده است. دوباره بررسی کنید.");
    throw error;
  }
}
