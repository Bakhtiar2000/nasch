-- D-86: real-visitor page speed. Anonymous samples, kept 90 days.

CREATE TYPE "WebVitalMetric" AS ENUM ('LCP', 'INP', 'CLS', 'FCP', 'TTFB');
CREATE TYPE "WebVitalRating" AS ENUM ('GOOD', 'NEEDS_IMPROVEMENT', 'POOR');
CREATE TYPE "WebVitalDevice" AS ENUM ('MOBILE', 'DESKTOP');

CREATE TABLE "web_vitals" (
    "id" TEXT NOT NULL,
    "metric" "WebVitalMetric" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "rating" "WebVitalRating" NOT NULL,
    "route" TEXT NOT NULL,
    "device" "WebVitalDevice" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "web_vitals_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "web_vitals_createdAt_idx" ON "web_vitals"("createdAt");
