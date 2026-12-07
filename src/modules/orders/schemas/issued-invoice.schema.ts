import { z } from "zod";

const money = z.number();
const optionalName = z.string().nullable();
const invoicePlanRow = z.object({
  kind: z.enum(["cash", "cheque", "credit"]),
  amount: z.number().positive(),
  due: z.string().nullable(),
  label: z.string(),
});

export const issuedInvoiceSchema = z.object({
  issuedAt: z.number().positive(),
  issuedBy: optionalName,
  ownerName: optionalName,
  accountName: optionalName,
  contactName: optionalName,
  billing: z.object({ city: z.string(), phone: z.string(), role: z.string() }).optional(),
  calc: z.object({ sub: money, disc: money, extra: money, net: money, vat: money, total: money }),
  vatRate: z.number(),
  noVat: z.boolean(),
  ship: money,
  install: money,
  discPct: z.number(),
  discAmt: money,
  validDays: z.number(),
  note: z.string(),
  items: z.array(z.object({
    id: z.string(), productId: z.string(), productName: z.string(), productCode: z.string(),
    unit: z.string(), qty: z.number(), price: money, discount: z.number(), color: z.string(),
    stockAtIssue: z.number().optional(),
  })),
  plan: z.array(invoicePlanRow),
});

export type IssuedInvoice = z.infer<typeof issuedInvoiceSchema>;

export function readIssuedInvoice(value: unknown): IssuedInvoice | undefined {
  const result = issuedInvoiceSchema.safeParse(value);
  return result.success ? result.data : undefined;
}

const invoiceTermsSchema = z.object({ plan: z.array(invoicePlanRow) });

export function readInvoicePlan(value: unknown): IssuedInvoice["plan"] | undefined {
  const result = invoiceTermsSchema.safeParse(value);
  return result.success ? result.data.plan : undefined;
}
