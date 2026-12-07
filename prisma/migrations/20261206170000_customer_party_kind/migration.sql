ALTER TABLE "accounts" ADD COLUMN "party_kind" TEXT;

UPDATE "accounts" SET "party_kind" = "kind" WHERE "kind" IN ('person', 'company');
