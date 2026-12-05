import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "@core/database/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { PERMISSION_MATRIX, ROLE_LABELS, ROLES, type Permission, type Role } from "@core/permissions";
import { storedFeatures, type Feature } from "@core/permissions/features";
import type { saveFeaturesSchema, saveRoleSchema } from "../schemas/access.schema";

type RoleInput = z.infer<typeof saveRoleSchema>;
export type AccessRole = {
  key: string; name: string; description: string; base: Role; permissions: Permission[]; custom: boolean; users: number;
  features?: Feature[];
};

export async function listAccessRoles(): Promise<AccessRole[]> {
  const rows = await prisma.role.findMany({ orderBy: { key: "asc" }, include: { _count: { select: { users: true } } } });
  return rows.flatMap((row) => {
    const base = ROLES.find((role) => role === (row.base ?? row.key));
    if (!base) return [];
    const selected = row.permissions;
    return [{ key: row.key, name: row.name || ROLE_LABELS[base], base, description: row.description,
      permissions: PERMISSION_MATRIX[base].filter((permission) => Array.isArray(selected) ? selected.includes(permission) : !row.base),
      custom: row.base !== null, users: row._count.users, features: storedFeatures(row.features) }];
  }).sort((a, b) => (ROLES.indexOf(a.base) - ROLES.indexOf(b.base)) || Number(a.custom) - Number(b.custom));
}

async function mutateAccess<T>(work: (db: Prisma.TransactionClient) => Promise<T>) {
  try {
    return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003", "P2034"].includes(error.code)) {
      throw conflict("نقش یا تخصیص آن تغییر کرده است. دوباره تلاش کنید.");
    }
    throw error;
  }
}

export async function saveRole(input: RoleInput, actor: string) {
  const { name, description, base } = input;
  const permissions = [...new Set(input.permissions)];
  if (permissions.some((permission) => !PERMISSION_MATRIX[base].includes(permission))) {
    throw badRequest("مجوزها باید از امکانات نقش پایه انتخاب شوند.");
  }
  return mutateAccess(async (db) => {
    const old = input.key ? await db.role.findUnique({ where: { key: input.key } }) : null;
    if (input.key && !old) throw notFound("نقش پیدا نشد.");
    if (old && !old.base && old.key !== base) throw badRequest("نقش پایهٔ سیستمی قابل تغییر نیست.");
    if (old?.key === "admin" && !permissions.includes("admin.users")) throw badRequest("مجوز مدیریت کاربران ادمین را حفظ کنید.");
    if (await db.role.findFirst({ where: { name, ...(old ? { key: { not: old.key } } : {}) }, select: { key: true } })) {
      throw conflict("نام نقش تکراری است.");
    }
    const data = { name, description, base: old && !old.base ? null : base, permissions };
    const role = old ? await db.role.update({ where: { key: old.key }, data }) : await db.role.create({ data: { key: "custom-" + randomUUID(), ...data } });
    await db.accessHistory.create({ data: {
      subject: role.key, actor, at: Date.now(), action: old ? "تغییر نقش" : "ایجاد نقش",
      ...(old ? { before: { name: old.name, description: old.description, base: old.base, permissions: old.permissions } } : {}),
      after: data,
    } });
    return { key: role.key };
  });
}

export async function deleteRole(key: string, actor: string) {
  return mutateAccess(async (db) => {
    const row = await db.role.findUnique({ where: { key }, include: { _count: { select: { users: true } } } });
    if (!row) throw notFound("نقش پیدا نشد.");
    if (!row.base) throw badRequest("نقش سیستمی قابل حذف نیست.");
    if (row._count.users) throw conflict("ابتدا کاربران را به نقش دیگری منتقل کنید.");
    await db.role.delete({ where: { key } });
    await db.accessHistory.create({ data: {
      subject: row.key, actor, at: Date.now(), action: "حذف نقش",
      before: { name: row.name, description: row.description, base: row.base, permissions: row.permissions },
    } });
  });
}

export async function listAccessHistory(userId?: string) {
  const rows = await prisma.accessHistory.findMany({
    where: userId ? { userId } : {}, orderBy: [{ at: "desc" }, { id: "desc" }], take: 250,
  });
  return rows.map((row) => ({ ...row, at: Number(row.at) }));
}
export type AccessHistoryRow = Awaited<ReturnType<typeof listAccessHistory>>[number];

export async function savePanelFeatures(input: z.infer<typeof saveFeaturesSchema>, actor: string) {
  return mutateAccess(async (db) => {
    const at = Date.now();
    if (input.kind === "role-features") {
      const role = await db.role.findUnique({ where: { key: input.key } });
      if (!role) throw notFound("نقش پیدا نشد.");
      if (role.key === "admin" && !input.enabled.includes("view:users")) throw badRequest("دسترسی مدیریت کاربران در نقش ادمین باید حفظ شود.");
      const after = [...new Set(input.enabled)];
      await db.role.update({ where: { key: role.key }, data: { features: after } });
      await db.accessHistory.create({ data: { subject: role.key, actor, at, action: "تغییر امکانات", before: role.features ?? Prisma.JsonNull, after } });
      return;
    }

    const user = await db.user.findUnique({ where: { id: input.key }, include: { roles: { select: { roleKey: true } } } });
    if (!user) throw notFound("کاربر پیدا نشد.");
    if (user.roles.some(({ roleKey }) => roleKey === "admin") && input.overrides["view:users"] === false) {
      throw badRequest("دسترسی مدیریت کاربران ادمین باید حفظ شود.");
    }
    await db.user.update({ where: { id: user.id }, data: { featureOverrides: input.overrides, updatedAt: at, rev: { increment: 1 } } });
    await db.accessHistory.create({ data: { userId: user.id, subject: user.name, actor, at, action: "تغییر امکانات", before: user.featureOverrides ?? Prisma.JsonNull, after: input.overrides } });
  });
}
