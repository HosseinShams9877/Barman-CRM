ALTER TABLE "buy_cheques" ADD COLUMN "paid_at" BIGINT;

CREATE TABLE "accounting_cheques" (
    "key" TEXT NOT NULL,
    "sayad" TEXT NOT NULL,
    "bank" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "beneficiary" TEXT NOT NULL,
    "hand_at" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "updated_at" BIGINT NOT NULL,
    "updated_by" TEXT NOT NULL,
    "registered_at" BIGINT,
    "registered_by" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "accounting_cheques_pkey" PRIMARY KEY ("key")
);

CREATE UNIQUE INDEX "accounting_cheques_sayad_key" ON "accounting_cheques"("sayad");
