-- CreateEnum
CREATE TYPE "StockTakeStatus" AS ENUM ('OPEN', 'COMMITTED', 'CANCELLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StockMovementType" ADD VALUE 'PURCHASE';
ALTER TYPE "StockMovementType" ADD VALUE 'DAMAGE';
ALTER TYPE "StockMovementType" ADD VALUE 'EXPIRY';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_TAKE';

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "trackBatches" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_records" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "invoiceNumber" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "totalCost" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_items" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "lineCost" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "purchase_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_batches" (
    "id" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "batchNumber" TEXT,
    "manufacturedOn" DATE,
    "expiresOn" DATE,
    "received" INTEGER NOT NULL,
    "remaining" INTEGER NOT NULL,
    "purchaseItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batch_allocations" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_takes" (
    "id" TEXT NOT NULL,
    "status" "StockTakeStatus" NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "createdBy" TEXT NOT NULL,
    "committedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "committedAt" TIMESTAMP(3),

    CONSTRAINT "stock_takes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_take_lines" (
    "id" TEXT NOT NULL,
    "stockTakeId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "expected" INTEGER NOT NULL,
    "counted" INTEGER,
    "countedAt" TIMESTAMP(3),

    CONSTRAINT "stock_take_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "suppliers_isActive_name_idx" ON "suppliers"("isActive", "name");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_records_reference_key" ON "purchase_records"("reference");

-- CreateIndex
CREATE INDEX "purchase_records_supplierId_receivedAt_idx" ON "purchase_records"("supplierId", "receivedAt");

-- CreateIndex
CREATE INDEX "purchase_records_receivedAt_idx" ON "purchase_records"("receivedAt");

-- CreateIndex
CREATE INDEX "purchase_items_variantId_idx" ON "purchase_items"("variantId");

-- CreateIndex
CREATE INDEX "purchase_items_purchaseId_idx" ON "purchase_items"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_batches_purchaseItemId_key" ON "inventory_batches"("purchaseItemId");

-- CreateIndex
CREATE INDEX "inventory_batches_variantId_expiresOn_idx" ON "inventory_batches"("variantId", "expiresOn");

-- CreateIndex
CREATE INDEX "inventory_batches_expiresOn_idx" ON "inventory_batches"("expiresOn");

-- CreateIndex
CREATE INDEX "batch_allocations_orderId_variantId_idx" ON "batch_allocations"("orderId", "variantId");

-- CreateIndex
CREATE INDEX "batch_allocations_batchId_idx" ON "batch_allocations"("batchId");

-- CreateIndex
CREATE INDEX "stock_takes_status_createdAt_idx" ON "stock_takes"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "stock_take_lines_stockTakeId_variantId_key" ON "stock_take_lines"("stockTakeId", "variantId");

-- AddForeignKey
ALTER TABLE "purchase_records" ADD CONSTRAINT "purchase_records_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "purchase_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_purchaseItemId_fkey" FOREIGN KEY ("purchaseItemId") REFERENCES "purchase_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_allocations" ADD CONSTRAINT "batch_allocations_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "inventory_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_allocations" ADD CONSTRAINT "batch_allocations_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_take_lines" ADD CONSTRAINT "stock_take_lines_stockTakeId_fkey" FOREIGN KEY ("stockTakeId") REFERENCES "stock_takes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_take_lines" ADD CONSTRAINT "stock_take_lines_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---- Guards (hand-written) -------------------------------------------------

ALTER TABLE "inventory_batches"
  ADD CONSTRAINT "inventory_batches_received_positive" CHECK ("received" > 0),
  ADD CONSTRAINT "inventory_batches_remaining_range" CHECK ("remaining" >= 0 AND "remaining" <= "received"),
  ADD CONSTRAINT "inventory_batches_dates_order" CHECK ("expiresOn" IS NULL OR "manufacturedOn" IS NULL OR "expiresOn" >= "manufacturedOn");

ALTER TABLE "batch_allocations"
  ADD CONSTRAINT "batch_allocations_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "purchase_items"
  ADD CONSTRAINT "purchase_items_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "purchase_items_cost_non_negative" CHECK ("unitCost" >= 0 AND "lineCost" >= 0);

ALTER TABLE "purchase_records"
  ADD CONSTRAINT "purchase_records_total_non_negative" CHECK ("totalCost" >= 0);

ALTER TABLE "stock_take_lines"
  ADD CONSTRAINT "stock_take_lines_counts_non_negative" CHECK ("expected" >= 0 AND ("counted" IS NULL OR "counted" >= 0));

-- Purchase references: PUR-1001, PUR-1002, …
CREATE SEQUENCE IF NOT EXISTS "purchase_number_seq" START WITH 1001;

-- A received purchase is a record of fact: never edited or deleted.
CREATE OR REPLACE FUNCTION nasch_purchases_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "purchase_records_append_only"
  BEFORE UPDATE OR DELETE ON "purchase_records"
  FOR EACH ROW EXECUTE FUNCTION nasch_purchases_append_only();
CREATE TRIGGER "purchase_items_append_only"
  BEFORE UPDATE OR DELETE ON "purchase_items"
  FOR EACH ROW EXECUTE FUNCTION nasch_purchases_append_only();

-- Lots explain stock, never exceed it: Σ remaining ≤ stockQuantity, checked at
-- commit so a transaction may move both in either order.
CREATE OR REPLACE FUNCTION nasch_check_lots() RETURNS trigger AS $$
DECLARE
  v_id text;
  lots integer;
  stock integer;
BEGIN
  IF TG_TABLE_NAME = 'inventory_batches' THEN
    v_id := NEW."variantId";
  ELSE
    v_id := NEW."id";
  END IF;
  SELECT COALESCE(SUM("remaining"), 0) INTO lots FROM "inventory_batches" WHERE "variantId" = v_id;
  IF lots = 0 THEN
    RETURN NULL;
  END IF;
  SELECT "stockQuantity" INTO stock FROM "product_variants" WHERE "id" = v_id;
  IF stock IS NULL OR lots > stock THEN
    RAISE EXCEPTION 'Lots of variant % hold % units but stock is %', v_id, lots, COALESCE(stock::text, 'untracked')
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "inventory_batches_within_stock"
  AFTER INSERT OR UPDATE ON "inventory_batches"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION nasch_check_lots();
CREATE CONSTRAINT TRIGGER "product_variants_cover_lots"
  AFTER UPDATE OF "stockQuantity" ON "product_variants"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION nasch_check_lots();
