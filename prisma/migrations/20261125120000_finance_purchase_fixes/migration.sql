-- Purchase side costs and supplier direct payments.
ALTER TABLE "buys"
  ADD COLUMN IF NOT EXISTS "side_costs" JSONB NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS "buy_payments" (
  "id" TEXT NOT NULL,
  "buy_id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "date" TEXT NOT NULL,
  "bank" TEXT NOT NULL DEFAULT '',
  "reference" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "void" BOOLEAN NOT NULL DEFAULT false,
  "by_user_id" TEXT,
  "created_at" BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT "buy_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "buy_payments_buy_id_fkey" FOREIGN KEY ("buy_id") REFERENCES "buys"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "buy_payments_by_user_id_fkey" FOREIGN KEY ("by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "buy_payments_buy_id_idx" ON "buy_payments"("buy_id");

-- Proposed customer payment destination and finalized receipt destination.
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "payment_bank" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "payment_account" TEXT NOT NULL DEFAULT '';

ALTER TABLE "order_payments"
  ADD COLUMN IF NOT EXISTS "bank" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "account" TEXT NOT NULL DEFAULT '';
