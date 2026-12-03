import Link from "next/link";
import { DataTable } from "@components/ui";
import { formatToman, toFaDigits } from "@core/formatting";
import type { Role } from "@core/permissions";
import type { WorkspaceDue } from "../services/workspace.service";

export function DeskReceivables({
  rows,
  role,
  canSeeMoney,
}: {
  rows: WorkspaceDue[];
  role: Role;
  canSeeMoney: boolean;
}) {
  const title = role === "sales" ? "سررسیدهای امروز" : "سررسیدهای باز";
  return (
    <section className="card desk-receivables">
      <div className="desk-section-head">
        <h2 className="h3">{title}</h2>
        <span className="tag-chip" data-tone="info">
          {toFaDigits(rows.length)} مورد
        </span>
      </div>
      {rows.length ? (
        <DataTable
          caption={title}
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            { key: "account", header: "مشتری", render: (row) => row.accountName },
            { key: "due", header: "سررسید", render: (row) => <bdi>{toFaDigits(row.due)}</bdi> },
            ...(canSeeMoney
              ? [
                  {
                    key: "amount",
                    header: "مبلغ (تومان)",
                    render: (row: WorkspaceDue) =>
                      row.amount === undefined ? "—" : formatToman(row.amount),
                  },
                ]
              : []),
            {
              key: "order",
              header: "شماره سفارش",
              render: (row) => (
                <Link className="link ltr" href={`/orders/${encodeURIComponent(row.orderId)}`}>
                  {toFaDigits(row.orderId)}
                </Link>
              ),
            },
          ]}
        />
      ) : (
        <p className="text-muted">سررسیدی برای نمایش وجود ندارد.</p>
      )}
    </section>
  );
}
