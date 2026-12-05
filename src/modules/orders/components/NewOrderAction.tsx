"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import { OrderFormDialog } from "./OrderFormDialog";

export function NewOrderAction({
  children,
  leadId,
  size,
  canRecordCosts,
}: {
  children: ReactNode;
  leadId?: string;
  size?: "sm";
  canRecordCosts?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        size={size}
        leadingIcon={<Icon name="plus" size="icon-sm" />}
      >
        {children}
      </Button>
      {open ? <OrderFormDialog open onClose={() => setOpen(false)} leadId={leadId} canRecordCosts={canRecordCosts} /> : null}
    </>
  );
}
