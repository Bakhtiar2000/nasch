-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST');

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('WEBSITE', 'PHONE', 'WALK_IN', 'SOCIAL', 'REFERRAL', 'OTHER');

-- CreateEnum
CREATE TYPE "LeadTopic" AS ENUM ('CUSTOM_CAKE', 'CORPORATE_GIFTING', 'BULK_ORDER', 'EVENT', 'GENERAL');

-- CreateEnum
CREATE TYPE "LeadActivityType" AS ENUM ('CREATED', 'MESSAGE', 'NOTE', 'CALL', 'STATUS', 'ASSIGNED', 'FOLLOW_UP', 'CONVERTED');

-- CreateTable
CREATE TABLE "leads" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "source" "LeadSource" NOT NULL,
    "topic" "LeadTopic" NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "company" TEXT,
    "message" TEXT NOT NULL,
    "eventDate" DATE,
    "quantity" INTEGER,
    "budget" DECIMAL(12,2),
    "locale" "Locale" NOT NULL DEFAULT 'bn',
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "assignedToId" TEXT,
    "nextFollowUpAt" TIMESTAMP(3),
    "lostReason" TEXT,
    "orderId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_activities" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" "LeadActivityType" NOT NULL,
    "note" TEXT,
    "fromStatus" "LeadStatus",
    "toStatus" "LeadStatus",
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leads_number_key" ON "leads"("number");

-- CreateIndex
CREATE UNIQUE INDEX "leads_orderId_key" ON "leads"("orderId");

-- CreateIndex
CREATE INDEX "leads_status_createdAt_idx" ON "leads"("status", "createdAt");

-- CreateIndex
CREATE INDEX "leads_assignedToId_status_idx" ON "leads"("assignedToId", "status");

-- CreateIndex
CREATE INDEX "leads_nextFollowUpAt_idx" ON "leads"("nextFollowUpAt");

-- CreateIndex
CREATE INDEX "leads_phone_idx" ON "leads"("phone");

-- CreateIndex
CREATE INDEX "lead_activities_leadId_createdAt_idx" ON "lead_activities"("leadId", "createdAt");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---- Guards (hand-written) -------------------------------------------------

ALTER TABLE "leads"
  ADD CONSTRAINT "leads_phone_e164" CHECK ("phone" ~ '^\+8801[3-9][0-9]{8}$'),
  ADD CONSTRAINT "leads_message_length" CHECK (char_length("message") BETWEEN 1 AND 2000),
  ADD CONSTRAINT "leads_quantity_positive" CHECK ("quantity" IS NULL OR "quantity" > 0),
  ADD CONSTRAINT "leads_budget_non_negative" CHECK ("budget" IS NULL OR "budget" >= 0),
  -- Converted means linked to the order it became, and only then.
  ADD CONSTRAINT "leads_converted_has_order" CHECK (("status" = 'CONVERTED') = ("orderId" IS NOT NULL)),
  ADD CONSTRAINT "leads_lost_has_reason" CHECK ("status" <> 'LOST' OR "lostReason" IS NOT NULL);

-- A lead's history is what happened: never rewritten.
CREATE OR REPLACE FUNCTION nasch_lead_activity_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Lead history is append-only' USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "lead_activities_append_only"
  BEFORE UPDATE OR DELETE ON "lead_activities"
  FOR EACH ROW EXECUTE FUNCTION nasch_lead_activity_append_only();
