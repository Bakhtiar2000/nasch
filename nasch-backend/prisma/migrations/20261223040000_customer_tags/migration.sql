-- CreateTable
CREATE TABLE "customer_tags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_tag_assignments" (
    "userId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "assignedBy" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_tag_assignments_pkey" PRIMARY KEY ("userId","tagId")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_tags_key_key" ON "customer_tags"("key");

-- CreateIndex
CREATE INDEX "customer_tag_assignments_tagId_idx" ON "customer_tag_assignments"("tagId");

-- AddForeignKey
ALTER TABLE "customer_tag_assignments" ADD CONSTRAINT "customer_tag_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_tag_assignments" ADD CONSTRAINT "customer_tag_assignments_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "customer_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: a tag name is trimmed, 1–40 characters, and its key is the
-- lower-case name, so "VIP" and "vip" can never be two tags.
ALTER TABLE "customer_tags"
  ADD CONSTRAINT "customer_tags_name_check"
    CHECK ("name" = btrim("name") AND char_length("name") BETWEEN 1 AND 40),
  ADD CONSTRAINT "customer_tags_key_check" CHECK ("key" = lower("name"));
