export type AccountingDirection = "rec" | "pay";
export type AccountingMethod = "cash" | "cheque" | "credit" | "delivery" | "card" | "transfer" | "payroll";

export type AccountingReceipt = {
  id: string;
  planIndex?: number | null;
  kind: AccountingMethod;
  amount: number;
  due: string | null;
  date: string | null;
  settled: boolean;
  clearanceDate?: string | null;
  sayad?: string | null;
  issuer?: string;
  bank?: string;
  serial?: string;
  beneficiary?: string;
};

export type AccountingChequeDetails = {
  sayad: string;
  bank: string;
  serial: string;
  issuer: string;
  beneficiary: string;
  handAt: string | null;
  note: string;
  updatedAt: number | null;
  updatedBy: string | null;
  registeredAt: number | null;
  revision: number;
};

export type AccountingRow = {
  key: string;
  documentId: string;
  party: string;
  kind: AccountingMethod;
  amount: number;
  due: string | null;
  paid: number;
  remaining: number;
  transactions: AccountingReceipt[];
  chequeIndex: number;
  chequeCount: number;
  details: AccountingChequeDetails | null;
  available?: number;
};
