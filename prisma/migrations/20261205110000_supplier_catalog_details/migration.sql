ALTER TABLE "suppliers"
  ADD COLUMN "bank" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "email" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "address" TEXT NOT NULL DEFAULT '';

WITH series AS (
  SELECT "id", "created_at", "invoice_number", CASE WHEN "kind" = 'agency' THEN 'A' ELSE 'S' END AS prefix
  FROM "suppliers"
), ranges AS (
  SELECT prefix, MAX(COALESCE(SUBSTRING(code FROM '^' || prefix || '([0-9]{1,9})$')::INTEGER, 0)) AS last
  FROM (SELECT DISTINCT prefix FROM series) AS prefixes
  CROSS JOIN (SELECT "id" AS code FROM series UNION ALL SELECT "invoice_number" FROM series) AS codes
  GROUP BY prefix
), missing AS (
  SELECT s."id", s.prefix, r.last + ROW_NUMBER() OVER (PARTITION BY s.prefix ORDER BY s."created_at", s."id") AS number
  FROM series s JOIN ranges r USING (prefix)
  WHERE s."invoice_number" IS NULL AND s."id" !~ ('^' || s.prefix || '[0-9]+$')
)
UPDATE "suppliers"
SET "invoice_number" = missing.prefix || LPAD(missing.number::TEXT, GREATEST(2, LENGTH(missing.number::TEXT)), '0')
FROM missing
WHERE "suppliers"."id" = missing."id";

INSERT INTO "document_sequences" ("prefix", "last")
SELECT SUBSTRING(code FROM '^[A-Z][A-Z_-]*') AS prefix, MAX(SUBSTRING(code FROM '[0-9]+$')::INTEGER)
FROM (
  SELECT "id" AS code FROM "suppliers" UNION ALL
  SELECT "invoice_number" AS code FROM "suppliers"
) AS codes
WHERE code ~ '^[A-Z][A-Z_-]*[0-9]{1,9}$'
GROUP BY SUBSTRING(code FROM '^[A-Z][A-Z_-]*')
ON CONFLICT ("prefix") DO UPDATE
SET "last" = GREATEST("document_sequences"."last", EXCLUDED."last");
