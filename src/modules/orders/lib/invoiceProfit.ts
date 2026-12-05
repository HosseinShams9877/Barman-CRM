import { z } from "zod";

const profitSchema = z.object({
  revenue: z.number(),
  cost: z.number().nullable(),
  expense: z.number(),
  gross: z.number().nullable(),
  net: z.number().nullable(),
});
export type InvoiceProfit = z.infer<typeof profitSchema>;

type Costs = {
  costOfGoodsSold?: bigint | number | null;
  directExpenses?: bigint | number | null;
  items: readonly { qty: number; unitCost?: bigint | number | null }[];
};

/** Invoice revenue excludes VAT. A partial set of line costs cannot produce a profit. */
export function invoiceProfit(revenue: number, { costOfGoodsSold, directExpenses, items }: Costs): InvoiceProfit {
  const cost = items.some((line) => (line.unitCost ?? null) !== null)
    ? items.every((line) => (line.unitCost ?? null) !== null)
      ? items.reduce((sum, line) => sum + line.qty * Number(line.unitCost), 0)
      : null
    : (costOfGoodsSold ?? null) === null ? null : Number(costOfGoodsSold);
  const gross = cost === null || items.length === 0 ? null : revenue - cost;
  const expense = Number(directExpenses ?? 0);
  return { revenue, cost, expense, gross, net: gross === null ? null : gross - expense };
}

export function recordedInvoiceProfit(row: Costs & { issuedProfit?: unknown }, revenue: number): InvoiceProfit {
  const issued = profitSchema.safeParse(row.issuedProfit);
  return issued.success ? issued.data : invoiceProfit(revenue, row);
}
