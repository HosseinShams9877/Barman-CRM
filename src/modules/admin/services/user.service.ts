/**
 * سرویس مدیریت کاربران — PHASE_07 §۵ / دروازه خروج ۱.
 *
 * قوانین کسب‌وکار (همه با ارجاع به Demo — CLAUDE.md §۱۳):
 *  - نام کاربر اجباری و یکتاست (admin.js:125؛ طرح داده @unique).
 *  - هر کاربر دقیقاً یک نقش دارد (admin.js:124 — select تک‌انتخابی).
 *  - غیرفعال‌سازی (`off`) کاربر را حذف نمی‌کند تا تاریخچه معتبر بماند
 *    (PHASE_07 §۱). کاربر غیرفعال نمی‌تواند وارد شود (core/auth/session).
 *  - غیرفعال‌سازی نشست‌های قبلی را باطل می‌کند: `sessionVersion` یک
 *    واحد افزایش می‌یابد (PHASE_07 §۸ — پیوند با فاز ۲).
 *  - رمز اولیه با bcrypt هش می‌شود (CD-17).
 */
import { prisma } from "@core/database/client";
import { Prisma } from "@prisma/client";
import { badRequest, conflict, notFound } from "@core/errors";
import { hashPassword } from "@core/auth/passwords";
import { resolvePanelFeatures, resolveRoleAccess, sessionRolesSelection } from "@core/auth/role-access";
import { ROLES, rolesHavePermission } from "@core/permissions";
import { storedOverrides, type FeatureOverrides } from "@core/permissions/features";
import { roleScopes } from "../constants/accessScopes";
import type { UserCreateInput, UserUpdateInput } from "../schemas/admin.schema";

/** کاربر مدیریت — بدون هش/نمک در پاسخ. */
export type AdminUserRow = {
  id: string;
  name: string;
  title: string;
  off: boolean;
  roles: string[];
  displayName?: string | null;
  mobile?: string | null;
  pending?: boolean;
  scopes?: string[];
  featureOverrides?: FeatureOverrides;
};

const now = () => Date.now();

function toRow(u: {
  id: string;
  name: string;
  title: string;
  off: boolean;
  displayName?: string | null;
  mobile?: string | null;
  pending?: boolean;
  scopes?: unknown;
  featureOverrides?: unknown;
  roles: { roleKey: string }[];
}): AdminUserRow {
  return {
    id: u.id,
    name: u.name,
    title: u.title,
    off: u.off,
    roles: u.roles.map((r) => r.roleKey),
    displayName: u.displayName ?? null,
    mobile: u.mobile ?? null,
    pending: u.pending ?? false,
    scopes: Array.isArray(u.scopes) ? u.scopes.filter((scope) => typeof scope === "string") : [],
    featureOverrides: storedOverrides(u.featureOverrides),
  };
}

/** فهرست کاربران بر اساس ترتیب ثبت، شامل کاربران غیرفعال. */
export async function listAdminUsers(): Promise<AdminUserRow[]> {
  const users = await prisma.user.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { roles: { select: { roleKey: true } } },
  });
  return users.map(toRow);
}

/** ایجاد کاربر — نام یکتا + رمز اولیه. */
async function assertRole(key: string, db: Prisma.TransactionClient = prisma) {
  const builtin = ROLES.find((role) => role === key);
  if (builtin) return builtin;
  const stored = await db.role.findUnique({ where: { key } });
  const custom = ROLES.find((role) => role === stored?.base);
  if (!custom) throw notFound("نقش انتخاب‌شده پیدا نشد.");
  return custom;
}

function checkScopes(scopes: string[], role: keyof typeof roleScopes) {
  if (!scopes.length || scopes.some((scope) => !roleScopes[role].includes(scope))) {
    throw badRequest("نقش و دست‌کم یک محدوده را انتخاب کنید.");
  }
  return [...new Set(scopes)];
}

export async function createUser(input: UserCreateInput, actor = "سامانه"): Promise<AdminUserRow> {
  const username = input.username ?? input.name;
  const dup = await prisma.user.findUnique({ where: { name: username } });
  if (dup) throw conflict("این نام کاربری قبلاً گرفته شده است.");
  const base = await assertRole(input.role);
  const scopes = input.scopes ? checkScopes(input.scopes, base) : undefined;

  const ts = now();
  const user = await prisma.user.create({
    data: {
      name: username,
      ...(input.username ? { displayName: input.name } : {}),
      ...(input.mobile !== undefined ? { mobile: input.mobile || null } : {}),
      ...(input.pending !== undefined ? { pending: input.pending } : {}),
      scopes,
      title: input.title,
      off: input.off,
      passwordHash: await hashPassword(input.password),
      passwordSalt: null,
      createdAt: ts,
      updatedAt: ts,
      roles: { create: [{ roleKey: input.role }] },
      history: { create: {
        actor, at: ts, subject: username, action: "ایجاد کاربر",
        after: { name: input.name, username, role: input.role, off: input.off, pending: input.pending ?? false, mobile: input.mobile ?? "", scopes: scopes ?? [] },
      } },
    },
    include: { roles: { select: { roleKey: true } } },
  });
  return toRow(user);
}

/**
 * ویرایش کاربر — نام/نقش/سمت/وضعیت/رمز.
 *
 * `off = true` شدن نشست‌های فعال را باطل می‌کند (`sessionVersion` افزایش).
 * رمز خالی (undefined) یعنی بدون تغییر.
 */
export async function updateUser(id: string, input: UserUpdateInput, actor = "سامانه"): Promise<AdminUserRow> {
  const passwordHash = input.password === undefined ? undefined : await hashPassword(input.password);
  try {
    return await prisma.$transaction((db) => updateUserInTransaction(db, id, input, actor, passwordHash), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw conflict("این نام کاربری قبلاً گرفته شده است.");
      if (error.code === "P2034") throw conflict("اطلاعات حساب تغییر کرده است. دوباره تلاش کنید.");
    }
    throw error;
  }
}

function managesUsers(assignment: Parameters<typeof resolveRoleAccess>[0], overrides: unknown) {
  const { roles, effectivePermissions } = resolveRoleAccess(assignment);
  const panel = resolvePanelFeatures(assignment, overrides);
  return (effectivePermissions?.includes("admin.users") ?? rolesHavePermission(roles, "admin.users")) && (!panel || panel.includes("view:users"));
}

async function updateUserInTransaction(db: Prisma.TransactionClient, id: string, input: UserUpdateInput, actor: string, passwordHash: string | undefined): Promise<AdminUserRow> {
  const existing = await db.user.findUnique({
    where: { id },
    include: { roles: { select: sessionRolesSelection } },
  });
  if (!existing) throw notFound("کاربر پیدا نشد.");

  const nextUsername = input.username ?? ((existing.displayName ?? null) === null ? input.name ?? existing.name : existing.name);
  if (nextUsername !== existing.name) {
    const dup = await db.user.findUnique({ where: { name: nextUsername } });
    if (dup) throw conflict("این نام کاربری قبلاً گرفته شده است.");
  }
  const nextRole = input.role ?? existing.roles[0]?.roleKey;
  const base = nextRole && (input.role !== undefined || input.scopes !== undefined) ? await assertRole(nextRole, db) : undefined;
  const scopes = input.scopes && base ? checkScopes(input.scopes, base) : input.role !== undefined && input.role !== existing.roles[0]?.roleKey ? [] : undefined;

  // فعال‌سازی مجدد کاربر نیازی به افزایش sessionVersion ندارد؛
  // غیرفعال‌سازی باید نشست‌های قدیمی را باطل کند (PHASE_07 §۸).
  const deactivate = (input.off === true && !existing.off) || (input.pending === true && !existing.pending);
  const before = {
    name: existing.displayName ?? existing.name, username: existing.name, role: existing.roles[0]?.roleKey ?? "",
    title: existing.title, off: existing.off, pending: existing.pending ?? false, mobile: existing.mobile ?? "",
    scopes: toRow(existing).scopes ?? [],
  };
  const after = {
    ...before, name: input.name ?? before.name, username: nextUsername, role: input.role ?? before.role,
    title: input.title ?? before.title, off: input.off ?? before.off, pending: input.pending ?? before.pending, mobile: input.mobile ?? before.mobile,
    scopes: scopes ?? before.scopes,
  };

  const roleChanged = input.role !== undefined && input.role !== before.role;
  if (!before.off && !before.pending && (deactivate || roleChanged) && managesUsers(existing.roles, existing.featureOverrides)) {
    const newRole = roleChanged ? await db.role.findUnique({ where: { key: after.role } }) : null;
    const stillManages = !after.off && !after.pending && newRole && managesUsers([{ roleKey: newRole.key, role: newRole }], existing.featureOverrides);
    if (!stillManages) {
      const others = await db.user.findMany({ where: { id: { not: id }, off: false, pending: false }, include: { roles: { select: sessionRolesSelection } } });
      if (!others.some((user) => managesUsers(user.roles, user.featureOverrides))) {
        throw conflict("آخرین حساب فعال مدیر کاربران باید دسترسی خود را حفظ کند.");
      }
    }
  }

  const ts = now();
  const user = await db.user.update({
    where: { id },
    data: {
      ...(nextUsername !== existing.name ? { name: nextUsername } : {}),
      ...(input.name !== undefined && (input.username || (existing.displayName ?? null) !== null) ? { displayName: input.name } : {}),
      ...(input.mobile !== undefined ? { mobile: input.mobile || null } : {}),
      ...(input.pending !== undefined ? { pending: input.pending } : {}),
      scopes,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.off !== undefined ? { off: input.off } : {}),
      ...(passwordHash !== undefined
        ? { passwordHash, passwordSalt: null }
        : {}),
      ...(input.role !== undefined
        ? {
            roles: {
              deleteMany: {},
              create: [{ roleKey: input.role }],
            },
          }
        : {}),
      ...(deactivate ? { sessionVersion: { increment: 1 } } : {}),
      updatedAt: ts,
      rev: { increment: 1 },
      history: { create: {
        actor, at: ts, subject: nextUsername, action: input.password ? "ویرایش کاربر و تغییر رمز" : "ویرایش کاربر",
        before, after,
      } },
    },
    include: { roles: { select: { roleKey: true } } },
  });
  return toRow(user);
}
