"use client";
import Link from "next/link";
import { useUrlHash } from "@core/utils/useUrlHash";
import { PageHeader } from "@components/shared/PageHeader";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { StockView } from "./StockView";
import { MovesTable } from "./MovesTable";
import { MoveFormDialog } from "./MoveFormDialog";
import { StockExitPanel } from "./StockExitPanel";
import { JobList } from "@modules/production/components/JobList";
import { DepotInventory } from "./DepotInventory";
import { LoadingState } from "@components/feedback";

export function StockPanel() {
  const hash = useUrlHash().slice(1);
  const tab = ["raw","moves","out","in"].includes(hash) ? hash : "depot";
  const me = useMeQuery();
  const depotOperator = me.data?.roles.includes("depot");
  const canMove = me.data?.permissions.includes("inventory.moves");
  const canViewJobs = me.data?.permissions.includes("production.view");
  const role = me.data?.roles[0];
  if (me.isPending) return <LoadingState label="بارگذاری نشست…" />;
  if ((role === "management" || role === "sales" || role === "depot") && tab === "depot" && me.data?.permissions.includes("inventory.view")) {
    return <>
      <DepotInventory line={hash === "stock-agency" ? "agency" : "prod"} />
      {role === "depot" ? <nav className="toolbar" aria-label="عملیات انبار">
        <Link className="btn subtle" href="#raw">مواد اولیه کارگاه</Link>
        <Link className="btn subtle" href="#in">ورود از تولید</Link>
        {canMove && <Link className="btn subtle" href="/stock/exits/depot">خروج دستی کالا</Link>}
        <Link className="btn subtle" href="#moves">گردش انبار</Link>
      </nav> : null}
    </>;
  }
  return <><PageHeader icon="warehouse" title={depotOperator ? "موجودی انبار" : "موجودی انبارها"} />
    <div className="seg-tabs panel-tabs card" role="tablist" aria-label="انبارها">{[["depot","انبار دپو (محصولات)"],["raw","مواد اولیه کارگاه"],["in","ورود از تولید"],["out","خروج دستی کالا"],["moves","گردش انبار"]].filter(([key]) => key !== "out" || canMove).map(([key,label]) => <Link key={key} role="tab" aria-selected={tab === key} href={`#${key}`}>{label}</Link>)}</div>
    {tab === "raw" || tab === "depot" ? <StockView key={tab} warehouse={tab} /> : tab === "moves" ? <MovesTable /> : tab === "in" ? canViewJobs ? <JobList initialStatus="sent" /> : <StockView warehouse="depot" /> : depotOperator ? <StockExitPanel warehouse="depot" inline /> : canMove ? <MoveFormDialog open inline defaultWarehouse="depot" onClose={() => { window.location.hash = "moves"; }} /> : <p className="hint">دسترسی ثبت حرکت ندارید.</p>}
  </>;
}
