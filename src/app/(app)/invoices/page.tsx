import { Suspense } from "react";
import { InvoicesPanel } from "@modules/orders/components/InvoicesPanel";
import { LoadingState } from "@components/feedback";

export default function InvoicesPage() {
  return <Suspense fallback={<LoadingState label="بارگذاری فاکتورها…" />}><InvoicesPanel /></Suspense>;
}
