import type { ReactNode } from "react";
import { cn } from "@core/utils";

export type Column<T> = {
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  className?: string;
};

export type DataTableProps<T> = {
  columns: readonly Column<T>[];
  rows: readonly T[];
  /** کلید منحصربه‌فرد هر ردیف. */
  rowKey: (row: T) => string;
  caption?: string;
  empty?: ReactNode;
  className?: string;
};

/**
 * جدول داده — ساختار .tbl-wrap/.tbl را پیچ می‌کند تا روی نمایشگرهای باریک
 * به جای سرریز افقی، اسکرول عمودی/خلاصه‌سازی داشته باشیم (CD-12).
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  empty,
  className,
}: DataTableProps<T>) {
  return (
    <div className={cn("tbl-wrap", className)}>
      <table className="tbl tbl-responsive" role="table">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((col) => (
              <th key={col.key} scope="col" role="columnheader" className={col.className}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.length === 0 ? (
            <tr role="row">
              <td role="cell" colSpan={columns.length}>{empty ?? "موردی وجود ندارد."}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} role="row">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    role="cell"
                    className={col.className}
                    data-label={typeof col.header === "string" && col.header ? col.header : undefined}
                  >
                    <div className="tbl-cell-value">{col.render ? col.render(row) : null}</div>
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
