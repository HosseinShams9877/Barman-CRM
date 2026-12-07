export type DepotStockRow = {
  productId: string;
  name: string;
  code: string;
  unit: string;
  color: string;
  model: string;
  grade: string;
  supplier: string | null;
  onHand: number;
  reserved: number;
  available: number;
};

export type DepotStockDetail = DepotStockRow & {
  history: { id: string; at: number; kind: string; qty: number; reference: string | null; location: string | null; balance: number }[];
  holds: { id: string; reference: string | null; recipient: string | null; qty: number; at: number; stage: number | null }[];
};
