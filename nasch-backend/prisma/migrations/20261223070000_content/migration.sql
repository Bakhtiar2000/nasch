-- CreateEnum
CREATE TYPE "ContentKind" AS ENUM ('PAGE', 'POST');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "BannerPlacement" AS ENUM ('HERO', 'PROMO');

-- CreateTable
CREATE TABLE "content_pages" (
    "id" TEXT NOT NULL,
    "kind" "ContentKind" NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "publishAt" TIMESTAMP(3),
    "showInFooter" BOOLEAN NOT NULL DEFAULT false,
    "titleBn" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "summaryBn" TEXT,
    "summaryEn" TEXT,
    "blocksBn" JSONB NOT NULL DEFAULT '[]',
    "blocksEn" JSONB NOT NULL DEFAULT '[]',
    "coverUrl" TEXT,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "banners" (
    "id" TEXT NOT NULL,
    "placement" "BannerPlacement" NOT NULL,
    "titleBn" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "textBn" TEXT,
    "textEn" TEXT,
    "ctaBn" TEXT,
    "ctaEn" TEXT,
    "href" TEXT,
    "imageUrl" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_sections" (
    "key" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_sections_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "redirects" (
    "id" TEXT NOT NULL,
    "fromPath" TEXT NOT NULL,
    "toPath" TEXT NOT NULL,
    "permanent" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "redirects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "content_pages_slug_key" ON "content_pages"("slug");

-- CreateIndex
CREATE INDEX "content_pages_kind_status_publishAt_idx" ON "content_pages"("kind", "status", "publishAt");

-- CreateIndex
CREATE INDEX "banners_placement_isActive_idx" ON "banners"("placement", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "redirects_fromPath_key" ON "redirects"("fromPath");


-- Guards (hand-written): the rules in content-rules.ts, held by the database too.
ALTER TABLE "content_pages"
  ADD CONSTRAINT "content_pages_published_has_time"
    CHECK ("status" = 'DRAFT' OR "publishAt" IS NOT NULL),
  ADD CONSTRAINT "content_pages_blocks_are_arrays"
    CHECK (jsonb_typeof("blocksBn") = 'array' AND jsonb_typeof("blocksEn") = 'array'),
  ADD CONSTRAINT "content_pages_slug_lower"
    CHECK ("slug" = lower("slug") AND length("slug") BETWEEN 1 AND 80),
  ADD CONSTRAINT "content_pages_titles"
    CHECK (length(btrim("titleBn")) > 0 AND length(btrim("titleEn")) > 0);

ALTER TABLE "banners"
  ADD CONSTRAINT "banners_window"
    CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "endsAt" > "startsAt"),
  ADD CONSTRAINT "banners_titles"
    CHECK (length(btrim("titleBn")) > 0 AND length(btrim("titleEn")) > 0);

ALTER TABLE "redirects"
  ADD CONSTRAINT "redirects_paths"
    CHECK (left("fromPath", 1) = '/' AND "fromPath" <> "toPath");

-- The homepage as it was before M-45, in the same order.
INSERT INTO "home_sections" ("key", "sortOrder", "isActive", "updatedAt") VALUES
  ('hero', 0, true, CURRENT_TIMESTAMP),
  ('promos', 1, true, CURRENT_TIMESTAMP),
  ('categories', 2, true, CURRENT_TIMESTAMP),
  ('featured', 3, true, CURRENT_TIMESTAMP),
  ('collections', 4, true, CURRENT_TIMESTAMP),
  ('posts', 5, true, CURRENT_TIMESTAMP),
  ('newsletter', 6, true, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
