-- D-73: merchandising badges on products, and a "Best sellers" home section.
-- D-74: a banner may sit at the top of one storefront page (placement PAGE).
-- D-75: the welcome pop-up.

-- CreateEnum
CREATE TYPE "PopupPages" AS ENUM ('HOME', 'ALL');

-- CreateEnum
CREATE TYPE "PopupTrigger" AS ENUM ('DELAY', 'SCROLL', 'EXIT');

-- CreateEnum
CREATE TYPE "PopupFrequency" AS ENUM ('ONCE', 'SESSION', 'DAILY');

-- CreateEnum
CREATE TYPE "ProductBadge" AS ENUM ('BEST_SELLER', 'NEW_ARRIVAL', 'LIMITED_EDITION', 'GIFT_PICK');

-- AlterEnum
ALTER TYPE "BannerPlacement" ADD VALUE 'PAGE';

-- AlterTable
ALTER TABLE "banners" ADD COLUMN     "pageKey" TEXT;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "badges" "ProductBadge"[] DEFAULT ARRAY[]::"ProductBadge"[];

-- CreateTable
CREATE TABLE "popups" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" JSONB NOT NULL DEFAULT '[]',
    "imageUrl" TEXT,
    "imageAlt" TEXT,
    "ctaLabel" TEXT,
    "ctaHref" TEXT,
    "couponCode" TEXT,
    "pages" "PopupPages" NOT NULL DEFAULT 'HOME',
    "trigger" "PopupTrigger" NOT NULL DEFAULT 'DELAY',
    "triggerValue" INTEGER NOT NULL DEFAULT 3,
    "frequency" "PopupFrequency" NOT NULL DEFAULT 'ONCE',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "priority" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "popups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "popups_isActive_priority_idx" ON "popups"("isActive", "priority");

-- The new home section goes after "featured", switched on; staff reorder it.
UPDATE "home_sections" SET "sortOrder" = "sortOrder" + 1
  WHERE "sortOrder" > COALESCE((SELECT "sortOrder" FROM "home_sections" WHERE "key" = 'featured'), 2147483646);
INSERT INTO "home_sections" ("key", "sortOrder", "isActive", "updatedAt")
  VALUES ('bestsellers', COALESCE((SELECT "sortOrder" FROM "home_sections" WHERE "key" = 'featured'), 99) + 1, true, CURRENT_TIMESTAMP)
  ON CONFLICT ("key") DO NOTHING;
