import { z } from "zod";
import { PERMISSIONS, ROLES } from "@core/permissions";
import { features } from "@core/permissions/features";

export const roleKey = z.string().regex(/^(?:[a-zA-Z]{1,20}|custom-[a-f0-9-]{36})$/);
export const saveRoleSchema = z.object({
  key: roleKey.optional(),
  name: z.string().trim().min(1).max(96),
  description: z.string().trim().max(250).default(""),
  base: z.enum(ROLES),
  permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length),
});
export const historyFilter = z.string().min(1).max(64);

const feature = z.enum(features);
export const saveFeaturesSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("role-features"), key: roleKey, enabled: z.array(feature).max(features.length) }),
  z.object({ kind: z.literal("user-features"), key: historyFilter, overrides: z.partialRecord(feature, z.boolean()) }),
]);
