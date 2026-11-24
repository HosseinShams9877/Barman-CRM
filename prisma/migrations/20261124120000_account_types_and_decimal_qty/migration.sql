-- CreateTable
CREATE TABLE "account_types" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "requires_name" BOOLEAN NOT NULL DEFAULT true,
    "system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" BIGINT NOT NULL DEFAULT 0,
    "updated_at" BIGINT NOT NULL DEFAULT 0
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_order_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "qty" REAL NOT NULL,
    "price" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "color" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_order_items" ("color", "discount", "id", "order_id", "price", "product_id", "qty") SELECT "color", "discount", "id", "order_id", "price", "product_id", "qty" FROM "order_items";
DROP TABLE "order_items";
ALTER TABLE "new_order_items" RENAME TO "order_items";
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Seed: چهار نوع حساب اولیه فاز ۳ (قابل ویرایش/حذف توسط ادمین؛ unknown سیستمی)
INSERT INTO "account_types" ("key", "label", "sort", "requires_name", "system", "created_at", "updated_at") VALUES
  ('customer', 'مشتری', 1, true, false, 1795495928201, 1795495928201),
  ('supplier', 'تأمین‌کننده', 2, true, false, 1795495928201, 1795495928201),
  ('partner', 'شریک', 3, true, false, 1795495928201, 1795495928201),
  ('unknown', 'ناشناخته', 9, false, true, 1795495928201, 1795495928201);
