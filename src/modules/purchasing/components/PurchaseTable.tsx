import type { ReactNode } from "react";

export function PurchaseTable({ headers, rows }: { headers: string[]; rows: { key: string | number; cells: ReactNode[] }[] }) {
  return <table className="data-table buy-table">
    <thead><tr>{headers.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, cells }) => <tr key={key}>
      {headers.map((label, index) => <td key={label} data-label={label}><div>{cells[index]}</div></td>)}
    </tr>)}</tbody>
  </table>;
}
