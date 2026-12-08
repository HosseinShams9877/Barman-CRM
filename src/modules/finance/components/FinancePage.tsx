/**
 * FinancePage — صفحه مالی (PHASE_06 §۶/§۱۲).
 *
 * ترکیب‌کننده صفحه: سرصفحه + دکمه ثبت تراکنش، لیست تراکنش‌ها،
 * طلب‌ها (بر اساس حساب)، بدهی‌ها (بر اساس تأمین‌کننده) و گزارش
 * جریان نقدی ماهانه. این کامپوننت حالت دیالوگ ثبت تراکنش را نگه
 * می‌دارد و باز کردن آن را از بخش‌های طلب/بدهی هم ممکن می‌کند.
 *
 * مجوز دکمه‌ها کلاینت است؛ منبع حقیقت سرور است (R-02/CD-05).
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import { useUrlHash } from "@core/utils/useUrlHash";
import { PageHeader } from "@components/shared/PageHeader";
import { Icon } from "@components/ui/Icon";
import { FinanceLedger } from "./FinanceLedger";
import { Button } from "@components/ui";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { TxnDialog } from "./TxnDialog";
import { TxnsView } from "./TxnsView";
import { CashflowReport } from "./CashflowReport";
import { AccountingView, type AccountingHash } from "./AccountingView";

export function FinancePage() {
  const me = useMeQuery();
  const canCreate = new Set(me.data?.permissions ?? []).has("finance.edit");

  const [dialogOpen, setDialogOpen] = useState(false);
  const hash = useUrlHash().slice(1);
  const tab = hash.startsWith("pay") ? "pay" : "rec";
  const transactionView = hash === "txns" || hash === "expenses";
  const ledgerView = !transactionView && hash !== "cashflow";
  const expenses = hash === "expenses";
  const sub = hash.endsWith("-d") ? "d" : hash.endsWith("-c") ? "c" : hash.endsWith("-i") ? "i" : "";
  const openDialog = (): void => setDialogOpen(true);
  const fixedTitles: Record<string, string> = {
    rec: "حساب‌های دریافتنی", pay: "حساب‌های پرداختنی", "rec-c": "چک‌های دریافتنی", "pay-c": "چک‌های پرداختنی",
  };
  const accountingView = !hash ? "rec" : Object.hasOwn(fixedTitles, hash) ? hash as AccountingHash : null;
  if (me.isPending) return null;
  if ((me.data?.roles[0] === "management" || me.data?.roles[0] === "finance") && accountingView) {
    return <AccountingView key={accountingView} view={accountingView} editable={canCreate} />;
  }

  return (
    <>
      <PageHeader icon="coins" title={expenses ? "هزینه‌ها" : fixedTitles[hash] ?? "حسابداری"}>
        {canCreate ? (
          <Button onClick={openDialog} leadingIcon={<span aria-hidden="true">+</span>}>
            {expenses ? "ثبت هزینه" : "ثبت هزینه / دریافت"}
          </Button>
        ) : null}
      </PageHeader>

      <div className="seg-tabs panel-tabs card" role="tablist" aria-label="مالی"><Link role="tab" aria-selected={tab === "rec" && ledgerView} href="#rec"><Icon name="download" size="icon-sm" />دریافتنی‌ها</Link><Link role="tab" aria-selected={tab === "pay" && ledgerView} href="#pay"><Icon name="upload" size="icon-sm" />پرداختنی‌ها</Link><Link role="tab" aria-selected={hash === "txns"} href="#txns">دریافت و پرداخت‌ها</Link><Link role="tab" aria-selected={expenses} href="#expenses">هزینه‌ها</Link><Link role="tab" aria-selected={hash === "cashflow"} href="#cashflow">جریان نقدی</Link></div>
      {ledgerView ? <nav className="fn-tabs" aria-label="زیربخش مالی">{[["", "سررسیدها"],["d",tab === "rec" ? "بدهکاران" : "بدهکاری‌های ما"],["c",tab === "rec" ? "چک‌های دریافتی" : "چک‌های صادره"], ...(tab === "rec" ? [["i", "چک‌های ناقص"]] : [])].map(([key,label]) => <Link key={key} href={`#${tab}${key ? "-"+key : ""}`} aria-current={sub === key ? "page" : undefined}>{label}</Link>)}</nav> : null}

      <div className="stack gap-8">
        {transactionView ? <section className="stack gap-4" aria-labelledby="finance-txns-head">
          <h2 className="h3" id="finance-txns-head">
            {expenses ? "فهرست هزینه‌ها" : "تراکنش‌ها"}
          </h2>
          <TxnsView key={hash} expensesOnly={expenses} />
        </section> : null}

        {tab === "rec" && sub === "d" ? <section className="stack gap-4" aria-labelledby="finance-receivables-head">
          <h2 className="h3" id="finance-receivables-head">
            طلب‌های دریافتی
          </h2>
          <FinanceLedger direction="rec" pastDue />
        </section> : null}

        {tab === "pay" && sub === "d" ? <section className="stack gap-4" aria-labelledby="finance-payables-head">
          <h2 className="h3" id="finance-payables-head">
            بدهی‌های پرداختی
          </h2>
          <FinanceLedger direction="pay" pastDue />
        </section> : null}

        {hash === "cashflow" ? <section className="stack gap-4" aria-labelledby="finance-cashflow-head">
          <h2 className="h3" id="finance-cashflow-head">
            جریان نقدی
          </h2>
          <CashflowReport />
        </section> : null}
        {ledgerView && sub !== "d" ? <FinanceLedger direction={tab} chequesOnly={sub === "c" || sub === "i"} incompleteOnly={sub === "i"} /> : null}
      </div>

      {canCreate && dialogOpen ? (
        <TxnDialog key={hash} expensesOnly={expenses} open={dialogOpen} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
}
