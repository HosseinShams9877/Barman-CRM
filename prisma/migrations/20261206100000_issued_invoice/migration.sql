ALTER TABLE "orders" ADD COLUMN "issued_invoice" JSONB;

ALTER TABLE "order_cheques" ADD COLUMN "cleared_at" BIGINT;
