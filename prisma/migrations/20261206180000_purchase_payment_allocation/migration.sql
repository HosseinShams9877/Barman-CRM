ALTER TABLE "buy_payments" ADD COLUMN "plan_index" INTEGER;
ALTER TABLE "buy_cheques" ADD COLUMN "plan_index" INTEGER;
ALTER TABLE "buy_cheques" ADD COLUMN "created_at" BIGINT;
