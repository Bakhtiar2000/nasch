-- M-67 / D-99: gift orders (message and "from" name for a printed card).

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "giftFrom" TEXT,
ADD COLUMN     "giftMessage" TEXT,
ADD COLUMN     "isGift" BOOLEAN NOT NULL DEFAULT false;

