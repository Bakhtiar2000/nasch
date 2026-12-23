-- CreateTable
CREATE TABLE "order_queues" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_queues_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_queues_nameKey_key" ON "order_queues"("nameKey");

-- CreateIndex
CREATE INDEX "orders_paymentStatus_placedAt_idx" ON "orders"("paymentStatus", "placedAt");

-- CreateIndex
CREATE INDEX "orders_placedAt_idx" ON "orders"("placedAt");


-- Hand-written (D-59). Plain (not CONCURRENTLY) index builds: the orders
-- table is small before launch, and Prisma runs a migration as one batch.
-- A queue's name is not blank and its key is the name, folded; the filters
-- are an object (the API checks the keys and values).
ALTER TABLE "order_queues"
  ADD CONSTRAINT "order_queues_name_check"
    CHECK (btrim("name") <> '' AND length("name") <= 60),
  ADD CONSTRAINT "order_queues_name_key_check"
    CHECK ("nameKey" = lower(regexp_replace(btrim("name"), '\s+', ' ', 'g'))),
  ADD CONSTRAINT "order_queues_filters_check"
    CHECK (jsonb_typeof("filters") = 'object');
