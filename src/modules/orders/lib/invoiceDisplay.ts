import { instantToJalaliIso } from "@core/calendar";
import { formatToman, toEnDigits, toFaDigits } from "@core/formatting";
import { getStageByStep } from "../constants";

export function normalizeInvoiceSearch(value: string): string {
  return toEnDigits(value).trim().toLowerCase()
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[–—−]/g, "-");
}

export function invoiceStageLabel(stage: number, confirmed: boolean): string {
  return stage === 5 && !confirmed
    ? "در انتظار تأیید مشتری"
    : getStageByStep(stage)?.label ?? "—";
}

export function invoiceAmount(rial: number) {
  return toFaDigits(formatToman(rial).replace(/,/g, "٬"));
}

export function invoiceDate(timestamp: number | undefined) {
  return timestamp ? toFaDigits(instantToJalaliIso(timestamp)) : "—";
}
