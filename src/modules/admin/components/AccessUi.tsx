"use client";

import { useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function AccessTable({ headers, rows }: { headers: string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  if (!rows.length) return <p className="card">رکوردی برای نمایش وجود ندارد.</p>;
  return <div className="card access-table"><table className="data-table">
    <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={headers[index]} data-label={headers[index]}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}

export function AccessDialog({ title, layout, submit, busy, error, children, onClose, onSubmit }: {
  title: string;
  layout?: "user" | "features";
  submit?: string;
  busy?: boolean;
  error?: string;
  children: ReactNode;
  onClose: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);

  return createPortal(<dialog id="details" ref={dialog} data-access-layout={layout ?? ""} data-catalog-editor="" aria-labelledby="access-dialog-title" onClose={onClose}>
    <header className="dialog-head"><h2 id="access-dialog-title">{title}</h2>
      <button type="button" className="btn subtle" data-close="" aria-label="بستن" onClick={close}>×</button>
    </header>
    <form className="dialog-body access-form" noValidate onSubmit={(event) => { event.preventDefault(); if (!busy) onSubmit?.(event); }}>
      <div className="access-modal-content">{children}</div>
      <footer className="access-modal-actions">
        <p className="error" role="alert">{error}</p>
        {submit && <button className="btn primary" type="submit" disabled={busy}>{submit}</button>}
        <button className="btn subtle" type="button" data-close="" onClick={close}>{submit ? "انصراف" : "بستن"}</button>
      </footer>
    </form>
  </dialog>, document.body);
}
