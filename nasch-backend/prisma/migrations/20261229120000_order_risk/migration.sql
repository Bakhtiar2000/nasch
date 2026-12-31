-- D-91: order risk score for cash-on-delivery orders, with its reasons.

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "riskReasons" JSONB,
ADD COLUMN     "riskScore" INTEGER;

-- CreateIndex
CREATE INDEX "orders_riskScore_placedAt_idx" ON "orders"("riskScore", "placedAt");

