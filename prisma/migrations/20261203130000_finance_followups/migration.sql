CREATE TABLE "finance_followups" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "order_id" TEXT NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "receivable_id" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "result" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "contact" TEXT NOT NULL DEFAULT '',
  "promise_at" TEXT,
  "next_at" TEXT,
  "actor" TEXT NOT NULL,
  "at" BIGINT NOT NULL
);
CREATE INDEX "finance_followups_order_id_receivable_id_at_idx" ON "finance_followups"("order_id", "receivable_id", "at");
