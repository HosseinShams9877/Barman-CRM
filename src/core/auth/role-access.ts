import { PERMISSION_MATRIX, ROLES, type Permission, type Role } from "../permissions/matrix";
import { defaultFeatures, features, storedFeatures, storedOverrides } from "../permissions/features";

export const sessionRolesSelection = { roleKey: true, role: { select: { base: true, permissions: true, features: true } } } as const;

type AssignedRole = { roleKey: string; role?: { base: string | null; permissions: unknown; features?: unknown } };

export function resolvePanelFeatures(assigned: AssignedRole[], value: unknown) {
  const entry = assigned.find(({ roleKey, role }) => ROLES.some((base) => base === (role?.base ?? roleKey)));
  const base = ROLES.find((role) => role === (entry?.role?.base ?? entry?.roleKey));
  if (!base) return undefined;
  const enabled = storedFeatures(entry?.role?.features);
  const overrides = storedOverrides(value);
  if (!enabled && !Object.keys(overrides).length) return undefined;
  const defaults = new Set(enabled ?? defaultFeatures[base]);
  return features.filter((feature) => overrides[feature] ?? defaults.has(feature));
}

export function resolveRoleAccess(assigned: AssignedRole[]) {
  const roles: Role[] = [];
  const allowed = new Set<Permission>();
  let restricted = false;
  for (const { roleKey, role } of assigned) {
    const base = ROLES.find((key) => key === (role?.base ?? roleKey));
    if (!base) continue;
    if (!roles.includes(base)) roles.push(base);
    if (role && (role.base || role.permissions !== null)) {
      restricted = true;
      const selected: unknown[] = Array.isArray(role.permissions) ? role.permissions : [];
      PERMISSION_MATRIX[base].filter((permission) => selected.includes(permission)).forEach((permission) => allowed.add(permission));
    } else {
      PERMISSION_MATRIX[base].forEach((permission) => allowed.add(permission));
    }
  }
  return { roles, ...(restricted ? { effectivePermissions: [...allowed] } : {}) };
}
