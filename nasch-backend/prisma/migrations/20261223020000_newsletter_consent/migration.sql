-- CreateEnum
CREATE TYPE "ConsentChannel" AS ENUM ('EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('GRANTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ConsentSource" AS ENUM ('NEWSLETTER_FORM', 'ACCOUNT', 'UNSUBSCRIBE_LINK', 'ADMIN');

-- CreateEnum
CREATE TYPE "SubscriberStatus" AS ENUM ('PENDING', 'CONFIRMED', 'UNSUBSCRIBED');

-- CreateTable
CREATE TABLE "marketing_consents" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "channel" "ConsentChannel" NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "ConsentStatus" NOT NULL,
    "source" "ConsentSource" NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_subscribers" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "locale" "Locale" NOT NULL DEFAULT 'bn',
    "status" "SubscriberStatus" NOT NULL DEFAULT 'PENDING',
    "confirmTokenHash" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "unsubscribedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "newsletter_subscribers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "marketing_consents_seq_key" ON "marketing_consents"("seq");

-- CreateIndex
CREATE INDEX "marketing_consents_channel_subject_seq_idx" ON "marketing_consents"("channel", "subject", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscribers_email_key" ON "newsletter_subscribers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscribers_confirmTokenHash_key" ON "newsletter_subscribers"("confirmTokenHash");

-- CreateIndex
CREATE INDEX "newsletter_subscribers_status_createdAt_idx" ON "newsletter_subscribers"("status", "createdAt");


-- ---- Guards (hand-written) -------------------------------------------------

ALTER TABLE "marketing_consents"
  ADD CONSTRAINT "marketing_consents_subject_form" CHECK (
    ("channel" = 'EMAIL' AND "subject" = lower("subject") AND position('@' in "subject") > 1)
    OR ("channel" = 'SMS' AND "subject" ~ '^\+8801[3-9][0-9]{8}$')
  );

ALTER TABLE "newsletter_subscribers"
  ADD CONSTRAINT "newsletter_subscribers_email_lower" CHECK ("email" = lower("email"));

-- Consent is evidence: a grant or withdrawal is never edited or removed.
CREATE OR REPLACE FUNCTION nasch_consent_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Marketing consent is append-only' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "marketing_consents_append_only"
  BEFORE UPDATE OR DELETE ON "marketing_consents"
  FOR EACH ROW EXECUTE FUNCTION nasch_consent_append_only();
