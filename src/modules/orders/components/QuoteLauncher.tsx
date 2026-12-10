"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function QuoteLauncher({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  if (!open) return null;
  return <dialog ref={dialog} className="quote-launcher" role="dialog" aria-labelledby="quote-launcher-title" onClose={onClose}>
    {/* عنوان (#quote-launcher-title) و «بازگشت» در سربرگ محتوا است — همان قالب صفحهٔ «ثبت خرید». */}
    <div className="quote-launch-content">{children}</div>
  </dialog>;
}
