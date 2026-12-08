import { z } from "zod";
import { isValidIranPhone, normalizePhone } from "@core/formatting";

const documentId = z.string().trim().min(1).max(64);
const contactPhone = z.string().trim().max(32).transform(normalizePhone)
  .refine((number) => !number || isValidIranPhone(number), "حداقل یک شماره معتبر وارد کنید.");

export const salesCustomerQuery = z.object({ customer: documentId.optional(), q: z.string().max(192).default("") });
export const salesCustomerSave = z.object({
  id: documentId,
  updatedAt: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  name: z.string().trim().min(1, "نام مشتری را وارد کنید.").max(192),
  city: z.string().trim().max(96),
  kind: z.enum(["person", "company"]),
  email: z.union([z.literal(""), z.email("ایمیل معتبر وارد کنید.")]),
  nid: z.string().trim().max(32),
  address: z.string().trim().max(512),
  phones: z.array(contactPhone).max(64).transform((numbers) => [...new Set(numbers.filter(Boolean))]),
  contacts: z.array(z.object({
    id: documentId.optional(),
    name: z.string().trim().min(1, "نام هر مخاطب را وارد کنید.").max(100),
    role: z.string().trim().max(96),
    phone: contactPhone,
  })).max(64),
}).strict();

export type SalesCustomerSave = z.output<typeof salesCustomerSave>;

/** مشتری جدید از میز کار مالی (admin-editors.js:customerDlg با id خالی). */
export const salesCustomerCreate = salesCustomerSave.omit({ id: true, updatedAt: true });
export type SalesCustomerCreate = z.output<typeof salesCustomerCreate>;
