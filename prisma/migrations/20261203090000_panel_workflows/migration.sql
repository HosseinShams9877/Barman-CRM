CREATE TABLE "stock_exits" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "warehouse" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "recipient" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "feedback" TEXT NOT NULL DEFAULT '',
  "approved_at" BIGINT,
  "exit_date" TEXT,
  "delivered_to" TEXT,
  "delivery_note" TEXT NOT NULL DEFAULT '',
  "created_at" BIGINT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX "stock_exits_warehouse_status_idx" ON "stock_exits" ("warehouse", "status");

CREATE TABLE "stock_exit_lines" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "exit_id" TEXT NOT NULL REFERENCES "stock_exits" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "item_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "qty" DOUBLE PRECISION NOT NULL,
  "price" BIGINT
);
CREATE INDEX "stock_exit_lines_exit_id_idx" ON "stock_exit_lines" ("exit_id");
CREATE INDEX "stock_exit_lines_item_id_idx" ON "stock_exit_lines" ("item_id");

CREATE TABLE "stock_exit_events" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "exit_id" TEXT NOT NULL REFERENCES "stock_exits" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "action" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "at" BIGINT NOT NULL,
  "note" TEXT NOT NULL DEFAULT ''
);
CREATE INDEX "stock_exit_events_exit_id_at_idx" ON "stock_exit_events" ("exit_id", "at");

CREATE TABLE "depot_locations" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "name_key" TEXT,
  "note" TEXT NOT NULL DEFAULT '',
  "disabled" BOOLEAN NOT NULL DEFAULT false,
  "deleted_at" BIGINT,
  "version" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX "depot_locations_name_key_key" ON "depot_locations" ("name_key");
ALTER TABLE "moves" ADD COLUMN "location_id" TEXT;
ALTER TABLE "moves" ADD COLUMN "location_name" TEXT;

CREATE TABLE "staff_positions" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "hourly" BIGINT,
  "daily" BIGINT,
  "fixed" BIGINT
);
CREATE UNIQUE INDEX "staff_positions_name_key" ON "staff_positions" ("name");

CREATE TABLE "staff_members" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "position_id" TEXT NOT NULL REFERENCES "staff_positions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "mode" TEXT,
  "hourly" BIGINT,
  "daily" BIGINT,
  "fixed" BIGINT
);
CREATE INDEX "staff_members_position_id_idx" ON "staff_members" ("position_id");

CREATE TABLE "payroll_records" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "staff_id" TEXT NOT NULL REFERENCES "staff_members" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "staff_name" TEXT NOT NULL,
  "position" TEXT NOT NULL,
  "start" TEXT NOT NULL,
  "end" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "work" DOUBLE PRECISION,
  "rate" BIGINT,
  "base" BIGINT NOT NULL,
  "benefits" JSONB NOT NULL,
  "deduction" BIGINT NOT NULL,
  "net" BIGINT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "version" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX "payroll_records_staff_id_start_end_key" ON "payroll_records" ("staff_id", "start", "end");

CREATE TABLE "payroll_payments" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "payroll_id" TEXT NOT NULL REFERENCES "payroll_records" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "method" TEXT NOT NULL,
  "amount" BIGINT NOT NULL,
  "reference" TEXT NOT NULL DEFAULT '',
  "date" TEXT NOT NULL,
  "due" TEXT,
  "cleared_on" TEXT
);
CREATE INDEX "payroll_payments_payroll_id_date_idx" ON "payroll_payments" ("payroll_id", "date");

CREATE TABLE "payroll_corrections" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "payroll_id" TEXT NOT NULL REFERENCES "payroll_records" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reason" TEXT NOT NULL,
  "before" BIGINT NOT NULL,
  "after" BIGINT NOT NULL,
  "actor" TEXT NOT NULL,
  "at" BIGINT NOT NULL
);
CREATE INDEX "payroll_corrections_payroll_id_at_idx" ON "payroll_corrections" ("payroll_id", "at");

CREATE TABLE "other_expenses" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "created_at" BIGINT NOT NULL,
  "receipt_name" TEXT,
  "receipt_type" TEXT,
  "receipt" BYTEA
);
CREATE INDEX "other_expenses_date_idx" ON "other_expenses" ("date");

CREATE TABLE "petty_cash_charges" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "fund" TEXT NOT NULL,
  "previous_id" TEXT,
  "previous_balance" INTEGER NOT NULL,
  "actual" INTEGER NOT NULL,
  "topup" INTEGER NOT NULL,
  "expense" INTEGER NOT NULL,
  "balance" INTEGER NOT NULL,
  "created_at" BIGINT NOT NULL
);
CREATE INDEX "petty_cash_charges_fund_created_at_idx" ON "petty_cash_charges" ("fund", "created_at");

ALTER TABLE "settings" ADD COLUMN "invoice_numbering" JSONB;
ALTER TABLE "orders" ADD COLUMN "invoice_number" TEXT;
ALTER TABLE "orders" ADD COLUMN "sale_number" TEXT;
ALTER TABLE "buys" ADD COLUMN "invoice_number" TEXT;
ALTER TABLE "accounts" ADD COLUMN "invoice_number" TEXT;
ALTER TABLE "suppliers" ADD COLUMN "invoice_number" TEXT;
CREATE UNIQUE INDEX "orders_invoice_number_key" ON "orders" ("invoice_number");
CREATE UNIQUE INDEX "orders_sale_number_key" ON "orders" ("sale_number");
CREATE UNIQUE INDEX "buys_invoice_number_key" ON "buys" ("invoice_number");
CREATE UNIQUE INDEX "accounts_invoice_number_key" ON "accounts" ("invoice_number");
CREATE UNIQUE INDEX "suppliers_invoice_number_key" ON "suppliers" ("invoice_number");
CREATE TABLE "document_sequences" ("prefix" TEXT PRIMARY KEY NOT NULL, "last" INTEGER NOT NULL);

CREATE TABLE "inventory_intakes" (
  "id" TEXT PRIMARY KEY NOT NULL, "source" TEXT NOT NULL, "reference" TEXT NOT NULL,
  "warehouse" TEXT NOT NULL, "closed" BOOLEAN NOT NULL DEFAULT false, "version" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "inventory_intakes_warehouse_closed_idx" ON "inventory_intakes" ("warehouse", "closed");
CREATE TABLE "intake_issues" (
  "id" TEXT PRIMARY KEY NOT NULL, "intake_id" TEXT NOT NULL REFERENCES "inventory_intakes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'pending', "category" TEXT NOT NULL, "note" TEXT NOT NULL, "lines" JSONB NOT NULL, "allowed" JSONB,
  "decision" TEXT, "decision_note" TEXT, "at" BIGINT NOT NULL
);
CREATE INDEX "intake_issues_intake_id_at_idx" ON "intake_issues" ("intake_id", "at");
CREATE TABLE "intake_receipts" (
  "id" TEXT PRIMARY KEY NOT NULL, "intake_id" TEXT NOT NULL REFERENCES "inventory_intakes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "at" BIGINT NOT NULL, "lines" JSONB NOT NULL
);
CREATE INDEX "intake_receipts_intake_id_at_idx" ON "intake_receipts" ("intake_id", "at");
