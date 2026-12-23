-- CreateEnum
CREATE TYPE "CapacityScope" AS ENUM ('PRODUCT', 'PRODUCT_TYPE', 'CATEGORY');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "deliveryDate" DATE;

-- CreateTable
CREATE TABLE "production_capacity_rules" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "CapacityScope" NOT NULL,
    "productId" TEXT,
    "productTypeId" TEXT,
    "categoryId" TEXT,
    "dailyMax" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "production_capacity_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_capacity_uses" (
    "ruleId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "production_capacity_uses_pkey" PRIMARY KEY ("ruleId","date")
);

-- CreateTable
CREATE TABLE "order_capacity_claims" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "order_capacity_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blackout_dates" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blackout_dates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "production_capacity_rules_scope_isActive_idx" ON "production_capacity_rules"("scope", "isActive");

-- CreateIndex
CREATE INDEX "order_capacity_claims_orderId_idx" ON "order_capacity_claims"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "blackout_dates_date_key" ON "blackout_dates"("date");

-- AddForeignKey
ALTER TABLE "production_capacity_uses" ADD CONSTRAINT "production_capacity_uses_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "production_capacity_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "production_capacity_rules" ADD CONSTRAINT "capacity_rules_daily_max_positive" CHECK ("dailyMax" > 0);
ALTER TABLE "production_capacity_rules" ADD CONSTRAINT "capacity_rules_scope_target" CHECK (
  ("scope" = 'PRODUCT' AND "productId" IS NOT NULL) OR
  ("scope" = 'PRODUCT_TYPE' AND "productTypeId" IS NOT NULL) OR
  ("scope" = 'CATEGORY' AND "categoryId" IS NOT NULL));
-- Capacity is claimed, never read-then-written; the row can never go negative.
ALTER TABLE "production_capacity_uses" ADD CONSTRAINT "capacity_uses_used_nonnegative" CHECK ("used" >= 0);
ALTER TABLE "order_capacity_claims" ADD CONSTRAINT "capacity_claims_quantity_positive" CHECK ("quantity" > 0);
