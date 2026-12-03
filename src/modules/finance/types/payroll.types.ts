import type { PayMode } from "@modules/admin/schemas/staff.schema";
export type PayrollBenefit = { title: string; amount: number };
export type PayrollRow = {
  id: string; staffId: string; staffName: string; position: string; start: string; end: string;
  mode: PayMode; work: number | null; rate: number | null; base: number; benefits: PayrollBenefit[];
  deduction: number; net: number; paid: number; available: number; remaining: number;
  note: string; version: number;
  payments: { id: string; method: string; amount: number; reference: string; date: string; due: string | null; clearedOn: string | null }[];
  corrections: { id: string; reason: string; before: number; after: number; actor: string; at: number }[];
};
