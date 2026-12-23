-- CreateEnum
CREATE TYPE "AnalyticsEventName" AS ENUM ('page_view', 'view_item_list', 'view_item', 'search', 'select_item', 'add_to_wishlist', 'add_to_cart', 'remove_from_cart', 'view_cart', 'begin_checkout', 'add_shipping_info', 'add_payment_info', 'purchase', 'refund', 'generate_lead', 'subscribe_newsletter');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "attribution" JSONB,
ADD COLUMN     "trafficCampaign" TEXT,
ADD COLUMN     "trafficMedium" TEXT,
ADD COLUMN     "trafficSource" TEXT,
ADD COLUMN     "visitorKey" TEXT;

-- CreateTable
CREATE TABLE "analytics_events" (
    "id" TEXT NOT NULL,
    "name" "AnalyticsEventName" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visitorKey" TEXT,
    "sessionKey" TEXT,
    "path" TEXT,
    "locale" "Locale",
    "productId" TEXT,
    "orderId" TEXT,
    "quantity" INTEGER,
    "value" DECIMAL(12,2),
    "currency" TEXT,
    "searchTerm" TEXT,
    "listName" TEXT,
    "source" TEXT,
    "medium" TEXT,
    "campaign" TEXT,

    CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "analytics_events_occurredAt_idx" ON "analytics_events"("occurredAt");

-- CreateIndex
CREATE INDEX "analytics_events_name_occurredAt_idx" ON "analytics_events"("name", "occurredAt");

-- CreateIndex
CREATE INDEX "analytics_events_sessionKey_idx" ON "analytics_events"("sessionKey");

-- CreateIndex
CREATE INDEX "orders_trafficSource_placedAt_idx" ON "orders"("trafficSource", "placedAt");


-- Hand-written: events are a record of what happened. They are never
-- rewritten; deleting is for the retention sweep only (13 months, SECURITY.md).
CREATE OR REPLACE FUNCTION nasch_analytics_events_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'analytics_events rows are append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER analytics_events_no_update
  BEFORE UPDATE ON "analytics_events"
  FOR EACH ROW EXECUTE FUNCTION nasch_analytics_events_immutable();

ALTER TABLE "analytics_events"
  ADD CONSTRAINT "analytics_events_quantity_check" CHECK ("quantity" IS NULL OR "quantity" > 0),
  ADD CONSTRAINT "analytics_events_value_check" CHECK ("value" IS NULL OR "value" >= 0);
