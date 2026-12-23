-- CreateTable
CREATE TABLE "analytics_daily" (
    "day" DATE NOT NULL,
    "name" "AnalyticsEventName" NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "medium" TEXT NOT NULL DEFAULT '',
    "campaign" TEXT NOT NULL DEFAULT '',
    "events" INTEGER NOT NULL,
    "visitors" INTEGER NOT NULL,
    "sessions" INTEGER NOT NULL,

    CONSTRAINT "analytics_daily_pkey" PRIMARY KEY ("day","name","source","medium","campaign")
);


-- Hand-written: counts are never negative, and a day holds no more distinct
-- visitors or sessions than it has events.
ALTER TABLE "analytics_daily"
  ADD CONSTRAINT "analytics_daily_counts_check"
    CHECK ("events" > 0 AND "visitors" >= 0 AND "sessions" >= 0
           AND "visitors" <= "events" AND "sessions" <= "events");
