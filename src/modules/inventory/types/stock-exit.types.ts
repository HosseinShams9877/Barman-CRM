import type { StockExitWarehouse } from "../schemas/stock-exit.schema";

export type StockExitStatus = "pending" | "returned" | "approved" | "delivered" | "cancelled";

export type StockExitRow = {
  id: string;
  warehouse: StockExitWarehouse;
  status: StockExitStatus;
  recipient: string;
  reason: string;
  note: string;
  feedback: string;
  createdAt: number;
  exitDate: string | null;
  deliveredTo: string | null;
  deliveryNote: string;
  version: number;
  lines: { id: string; itemId: string; name: string; unit: string; qty: number; model?: string | null; color?: string | null; grade?: string | null; price?: number | null }[];
  events: { id: string; action: string; actor: string; at: number; note: string }[];
};
