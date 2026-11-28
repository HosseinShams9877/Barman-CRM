import { Prisma } from "@prisma/client";
import { prisma } from "./client.ts";

export const DEFAULT_ACCOUNT_TYPES = [
  { key: "customer", label: "مشتری", sort: 1, requiresName: true, system: false },
  { key: "supplier", label: "تأمین‌کننده", sort: 2, requiresName: true, system: false },
  { key: "partner", label: "شریک", sort: 3, requiresName: true, system: false },
  { key: "unknown", label: "ناشناخته", sort: 9, requiresName: false, system: true },
] as const;

/** The protected unknown row marks an initialized catalog, even after an admin deletes defaults. */
export async function ensureDefaultAccountTypes(): Promise<void> {
  const now = BigInt(Date.now());
  const defaults = DEFAULT_ACCOUNT_TYPES.map(
    ({ key, label, sort, requiresName, system }) =>
      Prisma.sql`(${key}, ${label}, CAST(${sort} AS INTEGER), ${requiresName}, ${system}, ${now}, ${now})`,
  );
  await prisma.$executeRaw`
    WITH defaults ("key", "label", "sort", "requires_name", "system", "created_at", "updated_at") AS (
      VALUES ${Prisma.join(defaults)}
    )
    INSERT INTO "account_types" ("key", "label", "sort", "requires_name", "system", "created_at", "updated_at")
    SELECT "key", "label", "sort", "requires_name", "system", "created_at", "updated_at" FROM defaults
    WHERE NOT EXISTS (SELECT 1 FROM "account_types" WHERE "key" = 'unknown')
    ON CONFLICT ("key") DO NOTHING
  `;
}
