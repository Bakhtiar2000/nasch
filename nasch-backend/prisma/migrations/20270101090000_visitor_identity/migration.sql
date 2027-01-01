-- D-114: visitors linked to customers, scroll and time-on-page events, guest
-- baskets remember their browser. No BEGIN/COMMIT here: Prisma wraps it.

-- CreateEnum
CREATE TYPE "VisitorLinkSource" AS ENUM ('SIGN_IN', 'ORDER');

-- AlterEnum (new values are not used anywhere else in this migration)
ALTER TYPE "AnalyticsEventName" ADD VALUE 'scroll';
ALTER TYPE "AnalyticsEventName" ADD VALUE 'user_engagement';

-- AlterTable
ALTER TABLE "analytics_events" ADD COLUMN     "engagedSeconds" INTEGER,
ADD COLUMN     "scrollPercent" INTEGER;

ALTER TABLE "analytics_events"
  ADD CONSTRAINT "analytics_events_scroll_percent_check"
    CHECK ("scrollPercent" IS NULL OR "scrollPercent" IN (25, 50, 75, 90)),
  ADD CONSTRAINT "analytics_events_engaged_seconds_check"
    CHECK ("engagedSeconds" IS NULL OR "engagedSeconds" BETWEEN 1 AND 1800);

-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "visitorKey" TEXT;

-- CreateTable
CREATE TABLE "analytics_visitors" (
    "visitorKey" TEXT NOT NULL,
    "userId" TEXT,
    "orderId" TEXT,
    "via" "VisitorLinkSource" NOT NULL,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_visitors_pkey" PRIMARY KEY ("visitorKey"),
    -- An account or a guest's order, exactly one.
    CONSTRAINT "analytics_visitors_one_owner_check"
      CHECK (("userId" IS NULL) <> ("orderId" IS NULL))
);

-- CreateIndex
CREATE INDEX "analytics_visitors_userId_idx" ON "analytics_visitors"("userId");

-- CreateIndex
CREATE INDEX "analytics_events_visitorKey_occurredAt_idx" ON "analytics_events"("visitorKey", "occurredAt");

-- AddForeignKey
ALTER TABLE "analytics_visitors" ADD CONSTRAINT "analytics_visitors_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_visitors" ADD CONSTRAINT "analytics_visitors_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
