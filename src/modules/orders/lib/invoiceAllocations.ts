type Term = { kind: string; amount: number; due: string | null };
type Receipt = Term & { id: string; planIndex?: number | null };

const method = (kind: string) => kind === "card" || kind === "transfer" ? "cash" : kind;

/** Match explicit invoice allocations before using unambiguous legacy receipts. */
export function matchInvoiceAllocations<T extends Receipt>(terms: readonly Term[], receipts: readonly T[]) {
  const used = new Set<string>();
  const sameMethodAndAmount = (entry: Term, candidate: Term) => method(entry.kind) === method(candidate.kind)
    && entry.amount === candidate.amount;
  const payments = terms.map((entry, index) => {
    const assigned = receipts.filter((receipt) => receipt.planIndex === index);
    const immediate = method(entry.kind) === "cash";
    const legacy = receipts.filter((receipt) => typeof receipt.planIndex !== "number" && !used.has(receipt.id)
      && sameMethodAndAmount(entry, receipt) && (immediate || !entry.due || entry.due === receipt.due));
    const matched = assigned.length ? assigned
      : legacy.length === 1 && terms.filter((term) => sameMethodAndAmount(term, entry)
        && (immediate || term.due === entry.due)).length === 1 ? legacy : [];
    matched.forEach((receipt) => used.add(receipt.id));
    return matched;
  });
  return { payments, unlinked: receipts.filter((receipt) => !used.has(receipt.id)) };
}
