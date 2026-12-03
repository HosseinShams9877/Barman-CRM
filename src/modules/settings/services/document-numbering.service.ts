import { prisma } from "@core/database/client";
import { conflict, notFound } from "@core/errors";
import type { Prisma } from "@prisma/client";
import { defaultDocumentRules, documentRulesSchema, type DocumentKind, type DocumentRules } from "../schemas/document-numbering.schema";

export function parseDocumentRules(raw: unknown): DocumentRules | undefined {
  const parsed = documentRulesSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

export async function loadNumbering() {
  const [settings, sequences] = await Promise.all([
    prisma.setting.findUnique({ where: { id: 0 }, select: { invoiceNumbering: true } }),
    prisma.documentSequence.findMany(),
  ]);
  return {
    rules: parseDocumentRules(settings?.invoiceNumbering) ?? defaultDocumentRules,
    counters: Object.fromEntries(sequences.map(({ prefix, last }) => [prefix, last])),
  };
}

export async function saveNumbering(rules: DocumentRules) {
  await prisma.setting.update({
    where: { id: 0 },
    data: { invoiceNumbering: rules, updatedAt: BigInt(Date.now()), rev: { increment: 1 } },
  }).catch((error: unknown) => {
    if (error && typeof error === "object" && "code" in error && error.code === "P2025") {
      throw notFound("ابتدا تنظیمات پایه شرکت را ایجاد کنید.");
    }
    throw error;
  });
  return loadNumbering();
}

export async function issueDocumentNumber(db: Prisma.TransactionClient, kind: DocumentKind, rules?: DocumentRules) {
  if (!rules) return undefined;
  const { prefix, start, width } = rules[kind];
  // Prefix counters are global. Swapping prefixes or increasing an initial value
  // cannot recycle an already issued number.
  await db.documentSequence.upsert({ where: { prefix }, create: { prefix, last: start - 1 }, update: {} });
  await db.documentSequence.updateMany({ where: { prefix, last: { lt: start - 1 } }, data: { last: start - 1 } });
  const updated = await db.documentSequence.updateMany({ where: { prefix, last: { lt: 999_999_999 } }, data: { last: { increment: 1 } } });
  if (updated.count === 0) throw conflict("ظرفیت شماره‌گذاری این پیشوند پایان یافته است.");
  const sequence = await db.documentSequence.findUniqueOrThrow({ where: { prefix } });
  return prefix + String(sequence.last).padStart(width, "0");
}
