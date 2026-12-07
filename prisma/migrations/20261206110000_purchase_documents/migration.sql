ALTER TABLE "buys" ADD COLUMN "purchase_date" TEXT,
    ADD COLUMN "delivery_due" TEXT,
    ADD COLUMN "payment_plan" JSONB,
    ADD COLUMN "archived_at" BIGINT;

ALTER TABLE "buy_items" ADD COLUMN "sale_price" INTEGER;

CREATE INDEX "buys_archived_at_idx" ON "buys"("archived_at");
