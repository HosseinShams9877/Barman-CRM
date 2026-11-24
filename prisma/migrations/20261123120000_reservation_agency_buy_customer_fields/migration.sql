-- CreateTable
CREATE TABLE "reservations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "qty" REAL NOT NULL,
    "created_at" BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "reservations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reservations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_accounts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'unknown',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "address" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "nid" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" BIGINT NOT NULL DEFAULT 0,
    "updated_at" BIGINT NOT NULL DEFAULT 0
);
INSERT INTO "new_accounts" ("active", "address", "created_at", "id", "kind", "name", "note", "updated_at") SELECT "active", "address", "created_at", "id", "kind", "name", "note", "updated_at" FROM "accounts";
DROP TABLE "accounts";
ALTER TABLE "new_accounts" RENAME TO "accounts";
CREATE INDEX "accounts_active_idx" ON "accounts"("active");
CREATE TABLE "new_buy_cheques" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "buy_id" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "due" TEXT NOT NULL,
    "sayad" TEXT,
    "bank" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'issued',
    CONSTRAINT "buy_cheques_buy_id_fkey" FOREIGN KEY ("buy_id") REFERENCES "buys" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_buy_cheques" ("amount", "buy_id", "due", "id", "sayad", "status") SELECT "amount", "buy_id", "due", "id", "sayad", "status" FROM "buy_cheques";
DROP TABLE "buy_cheques";
ALTER TABLE "new_buy_cheques" RENAME TO "buy_cheques";
CREATE INDEX "buy_cheques_buy_id_idx" ON "buy_cheques"("buy_id");
CREATE INDEX "buy_cheques_status_idx" ON "buy_cheques"("status");
CREATE TABLE "new_buy_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "buy_id" TEXT NOT NULL,
    "material_id" TEXT,
    "product_id" TEXT,
    "qty" REAL NOT NULL,
    "price" INTEGER NOT NULL,
    CONSTRAINT "buy_items_buy_id_fkey" FOREIGN KEY ("buy_id") REFERENCES "buys" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "buy_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "buy_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_buy_items" ("buy_id", "id", "material_id", "price", "qty") SELECT "buy_id", "id", "material_id", "price", "qty" FROM "buy_items";
DROP TABLE "buy_items";
ALTER TABLE "new_buy_items" RENAME TO "buy_items";
CREATE INDEX "buy_items_buy_id_idx" ON "buy_items"("buy_id");
CREATE INDEX "buy_items_material_id_idx" ON "buy_items"("material_id");
CREATE TABLE "new_buys" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "supplier_id" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'raw',
    "status" TEXT NOT NULL DEFAULT 'req',
    "total" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,
    "updated_at" BIGINT NOT NULL,
    "rev" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "buys_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "buys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_buys" ("created_at", "created_by", "id", "note", "rev", "status", "supplier_id", "total", "updated_at") SELECT "created_at", "created_by", "id", "note", "rev", "status", "supplier_id", "total", "updated_at" FROM "buys";
DROP TABLE "buys";
ALTER TABLE "new_buys" RENAME TO "buys";
CREATE INDEX "buys_status_idx" ON "buys"("status");
CREATE INDEX "buys_supplier_id_idx" ON "buys"("supplier_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "reservations_product_id_idx" ON "reservations"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_order_id_product_id_key" ON "reservations"("order_id", "product_id");

