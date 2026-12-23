-- CreateTable
CREATE TABLE "cart_reminders" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cartUpdatedAt" TIMESTAMP(3) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "channel" "ConsentChannel" NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cart_reminders_sentAt_idx" ON "cart_reminders"("sentAt");

-- CreateIndex
CREATE INDEX "cart_reminders_userId_sentAt_idx" ON "cart_reminders"("userId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "cart_reminders_cartId_cartUpdatedAt_sequence_key" ON "cart_reminders"("cartId", "cartUpdatedAt", "sequence");

-- CreateIndex
CREATE INDEX "carts_updatedAt_idx" ON "carts"("updatedAt");

-- AddForeignKey
ALTER TABLE "cart_reminders" ADD CONSTRAINT "cart_reminders_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---- Guards (hand-written) -------------------------------------------------

ALTER TABLE "cart_reminders"
  ADD CONSTRAINT "cart_reminders_sequence_range" CHECK ("sequence" BETWEEN 1 AND 3);
