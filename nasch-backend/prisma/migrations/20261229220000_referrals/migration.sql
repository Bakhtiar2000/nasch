-- M-73 / D-105: referral codes (coupons with a referrer) and the rewards they earn.

-- CreateEnum
CREATE TYPE "ReferralOutcome" AS ENUM ('REWARDED', 'CAP_REACHED', 'ALREADY_REFERRED', 'SELF_REFERRAL', 'ACCOUNT_CLOSED');

-- AlterTable
ALTER TABLE "coupons" ADD COLUMN     "referrerId" TEXT;

-- CreateTable
CREATE TABLE "referral_rewards" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "refereeKey" TEXT NOT NULL,
    "outcome" "ReferralOutcome" NOT NULL,
    "couponId" TEXT,
    "amount" DECIMAL(12,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_rewards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "referral_rewards_orderId_key" ON "referral_rewards"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "referral_rewards_couponId_key" ON "referral_rewards"("couponId");

-- CreateIndex
CREATE INDEX "referral_rewards_referrerId_createdAt_idx" ON "referral_rewards"("referrerId", "createdAt");

-- CreateIndex
CREATE INDEX "referral_rewards_refereeKey_idx" ON "referral_rewards"("refereeKey");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_referrerId_key" ON "coupons"("referrerId");

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A reward row carries a coupon and an amount exactly when it rewarded.
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_rewarded_check"
  CHECK (("outcome" = 'REWARDED') = ("couponId" IS NOT NULL AND "amount" IS NOT NULL));
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_amount_check"
  CHECK ("amount" IS NULL OR "amount" > 0);
