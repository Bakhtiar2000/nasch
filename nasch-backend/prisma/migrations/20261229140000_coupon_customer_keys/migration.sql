-- M-61 / D-94: coupon per-customer limits count the same phone, delivery address
-- or browser, not only the same account or guest phone.

-- AlterTable
ALTER TABLE "coupon_redemptions" ADD COLUMN     "addressKey" TEXT,
ADD COLUMN     "phoneKey" TEXT,
ADD COLUMN     "visitorKey" TEXT;

-- CreateIndex
CREATE INDEX "coupon_redemptions_couponId_phoneKey_idx" ON "coupon_redemptions"("couponId", "phoneKey");

-- CreateIndex
CREATE INDEX "coupon_redemptions_couponId_addressKey_idx" ON "coupon_redemptions"("couponId", "addressKey");

-- CreateIndex
CREATE INDEX "coupon_redemptions_couponId_visitorKey_idx" ON "coupon_redemptions"("couponId", "visitorKey");


-- Backfill from the orders the coupons were used on: the phone hashed the way
-- the app hashes it (sha256 hex, first 32), and the browser key. Old rows get
-- no address key (the app's street normalisation is not reproducible in SQL).
UPDATE "coupon_redemptions" r
SET "phoneKey" = left(encode(sha256(convert_to(o."customerPhone", 'UTF8')), 'hex'), 32),
    "visitorKey" = o."visitorKey"
FROM "orders" o
WHERE o."id" = r."orderId";
