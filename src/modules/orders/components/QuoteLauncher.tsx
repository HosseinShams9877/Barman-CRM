"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function QuoteLauncher({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  if (!open) return null;
  return <dialog ref={dialog} className="quote-launcher" role="dialog" aria-labelledby="quote-launcher-title" onClose={onClose}>
    <div className="quote-launch-content">{children}</div>
    <footer className="quote-launch-footer">
      <h2 id="quote-launcher-title">ثبت پیش‌فاکتور</h2>
      <button type="button" aria-label="بستن" onClick={() => dialog.current?.close()}>×</button>
    </footer>
  </dialog>;
}
