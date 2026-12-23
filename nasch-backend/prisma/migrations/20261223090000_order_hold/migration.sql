-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "heldAt" TIMESTAMP(3),
ADD COLUMN     "heldById" TEXT,
ADD COLUMN     "holdReason" TEXT;


-- A hold has a reason, a time and a person, or nothing at all (D-57).
ALTER TABLE "orders" ADD CONSTRAINT "orders_hold_check" CHECK (
  ("holdReason" IS NULL AND "heldAt" IS NULL AND "heldById" IS NULL)
  OR ("holdReason" IS NOT NULL AND length(btrim("holdReason")) > 0 AND "heldAt" IS NOT NULL AND "heldById" IS NOT NULL)
);
