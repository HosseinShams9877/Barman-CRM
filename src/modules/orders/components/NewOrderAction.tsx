"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@components/ui/Icon";

export function NewOrderAction({
  children,
  leadId,
  size,
  href,
  className,
}: {
  children: ReactNode;
  leadId?: string;
  size?: "sm";
  href?: string;
  className?: string;
}) {
  const target = href ?? (leadId ? "/orders/new?lead=" + encodeURIComponent(leadId) : "/orders/new");
  return <Link href={target} className={["btn", "btn-primary", size === "sm" && "btn-sm", className].filter(Boolean).join(" ")}>
    <Icon name="plus" size="icon-sm" />{children}
  </Link>;
}
