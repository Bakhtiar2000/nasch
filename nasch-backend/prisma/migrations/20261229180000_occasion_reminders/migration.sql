-- M-68 / D-100: occasion reminders (opt-in, one per occasion per year).

-- CreateTable
CREATE TABLE "occasion_reminders" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "day" INTEGER NOT NULL,
    "daysBefore" INTEGER NOT NULL DEFAULT 5,
    "lastSentYear" INTEGER,
    "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "occasion_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "occasion_reminders_userId_idx" ON "occasion_reminders"("userId");

-- AddForeignKey
ALTER TABLE "occasion_reminders" ADD CONSTRAINT "occasion_reminders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A real calendar day; the app checks the month's length too.
ALTER TABLE "occasion_reminders"
  ADD CONSTRAINT "occasion_reminders_day_chk" CHECK ("month" BETWEEN 1 AND 12 AND "day" BETWEEN 1 AND 31 AND "daysBefore" BETWEEN 1 AND 14);
