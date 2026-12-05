ALTER TABLE "products" ADD COLUMN "bom_version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "bom"
  ADD COLUMN "input_qty" DOUBLE PRECISION,
  ADD COLUMN "input_unit" TEXT,
  ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

WITH ordered AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "product_id" ORDER BY "id") - 1 AS position
  FROM "bom"
)
UPDATE "bom"
SET "position" = ordered.position
FROM ordered
WHERE "bom"."id" = ordered."id";
