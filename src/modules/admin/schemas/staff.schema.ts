import { z } from "zod";
export const payModes = { fixed: "مبلغ ثابت", hourly: "ساعتی", daily: "روزانه" } as const;
export const payModeSchema = z.enum(["fixed", "hourly", "daily"]);
const rate = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable();
const fields = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().trim().min(1, "نام را وارد کنید.").max(100),
  hourly: rate, daily: rate, fixed: rate,
});
export const saveStaffSchema = z.discriminatedUnion("kind", [
  fields.extend({ kind: z.literal("position"), mode: payModeSchema }),
  fields.extend({ kind: z.literal("employee"), mode: payModeSchema.nullable(), positionId: z.string().min(1).max(64) }),
]);

export type PayMode = z.infer<typeof payModeSchema>;
export type SaveStaff = z.infer<typeof saveStaffSchema>;
export type StaffRates = Record<PayMode, number | null>;
export type StaffPosition = StaffRates & { id: string; name: string; mode: PayMode };
export type StaffMember = StaffRates & { id: string; name: string; mode: PayMode | null; positionId: string };
export type StaffDirectory = { positions: StaffPosition[]; employees: StaffMember[] };

export function effectiveRates(person: StaffMember, position: StaffPosition) {
  return {
    position: position.name,
    mode: person.mode ?? position.mode,
    hourly: person.hourly ?? position.hourly,
    daily: person.daily ?? position.daily,
    fixed: person.fixed ?? position.fixed,
  };
}
