-- D-81: homepage sections become typed rows with settings. A type may appear
-- more than once, so the key stops being the row's identity: it becomes the
-- type, and each row gets its own id. The old "featured" and "bestsellers"
-- rows turn into product shelves; a ribbon of words joins under the hero
-- (it used to be part of the hero). Order and on/off are kept.

ALTER TABLE "home_sections" DROP CONSTRAINT "home_sections_pkey";
ALTER TABLE "home_sections" RENAME COLUMN "key" TO "type";
ALTER TABLE "home_sections" ADD COLUMN "id" TEXT;
UPDATE "home_sections" SET "id" = gen_random_uuid()::text;
ALTER TABLE "home_sections" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "home_sections" ADD CONSTRAINT "home_sections_pkey" PRIMARY KEY ("id");
ALTER TABLE "home_sections" ADD COLUMN "settings" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "home_sections" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "home_sections" SET "type" = 'products', "settings" = '{"source":"featured"}'
  WHERE "type" = 'featured';
UPDATE "home_sections" SET "type" = 'products', "settings" = '{"source":"BEST_SELLER"}'
  WHERE "type" = 'bestsellers';

-- Room for the ribbon straight after the hero.
UPDATE "home_sections" SET "sortOrder" = "sortOrder" * 10;
INSERT INTO "home_sections" ("id", "type", "sortOrder", "isActive", "settings", "updatedAt")
  SELECT gen_random_uuid()::text, 'ribbon', "sortOrder" + 5, "isActive", '{}', CURRENT_TIMESTAMP
  FROM "home_sections" WHERE "type" = 'hero';

CREATE INDEX "home_sections_sortOrder_idx" ON "home_sections"("sortOrder");
