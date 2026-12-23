-- CreateEnum
CREATE TYPE "CampaignDiscountType" AS ENUM ('PERCENT', 'FIXED');

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "campaignId" TEXT;

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "discountType" "CampaignDiscountType" NOT NULL,
    "discountValue" DECIMAL(12,2) NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campaigns_isActive_endsAt_idx" ON "campaigns"("isActive", "endsAt");

-- CreateIndex
CREATE INDEX "campaigns_collectionId_idx" ON "campaigns"("collectionId");

-- CreateIndex
CREATE INDEX "order_items_campaignId_idx" ON "order_items"("campaignId");

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand-written: what a campaign may say.
ALTER TABLE "campaigns"
  ADD CONSTRAINT "campaigns_name_check"
    CHECK ("name" = btrim("name") AND char_length("name") BETWEEN 1 AND 80),
  ADD CONSTRAINT "campaigns_window_check" CHECK ("endsAt" > "startsAt"),
  ADD CONSTRAINT "campaigns_discount_check" CHECK (
    ("discountType" = 'PERCENT' AND "discountValue" >= 1 AND "discountValue" <= 90)
    OR ("discountType" = 'FIXED' AND "discountValue" > 0)
  );
