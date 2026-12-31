-- D-92: contacts (phone, address, browser) that may not place a cash order.

-- CreateEnum
CREATE TYPE "BlockKind" AS ENUM ('PHONE', 'ADDRESS', 'DEVICE');

-- CreateTable
CREATE TABLE "blocked_contacts" (
    "id" TEXT NOT NULL,
    "kind" "BlockKind" NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "orderId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "blocked_contacts_createdAt_idx" ON "blocked_contacts"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "blocked_contacts_kind_key_key" ON "blocked_contacts"("kind", "key");

