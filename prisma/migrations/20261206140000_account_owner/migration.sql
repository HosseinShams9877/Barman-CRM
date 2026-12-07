ALTER TABLE "accounts" ADD COLUMN "owner_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "accounts_owner_id_idx" ON "accounts"("owner_id");
