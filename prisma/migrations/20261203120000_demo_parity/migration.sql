ALTER TABLE "orders"
  ADD COLUMN "cost_of_goods_sold" BIGINT,
  ADD COLUMN "direct_expenses" BIGINT,
  ADD COLUMN "issued_profit" JSONB;

ALTER TABLE "order_items" ADD COLUMN "unit_cost" BIGINT;

ALTER TABLE "intake_issues"
  ADD COLUMN "photo" BYTEA,
  ADD COLUMN "photo_type" TEXT;

ALTER TABLE "lead_followups"
  ADD COLUMN "next_action" TEXT,
  ADD COLUMN "next_time" TEXT;

ALTER TABLE "users" ADD COLUMN "display_name" TEXT, ADD COLUMN "mobile" TEXT,
  ADD COLUMN "pending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "roles" ADD COLUMN "base" TEXT, ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "permissions" JSONB;

CREATE TABLE "access_history" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "subject" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "at" BIGINT NOT NULL,
  "before" JSONB,
  "after" JSONB
);
CREATE INDEX "access_history_user_id_at_idx" ON "access_history"("user_id", "at");
