-- The site runs in English only (D-72). Nothing is dropped: the Bengali
-- columns stay (so this can be undone), they are just no longer required, and
-- new rows default to English.
ALTER TABLE "content_pages" ALTER COLUMN "titleBn" DROP NOT NULL;
ALTER TABLE "banners" ALTER COLUMN "titleBn" DROP NOT NULL;
ALTER TABLE "menu_items" ALTER COLUMN "labelBn" DROP NOT NULL;

ALTER TABLE "users" ALTER COLUMN "locale" SET DEFAULT 'en';
ALTER TABLE "orders" ALTER COLUMN "locale" SET DEFAULT 'en';
ALTER TABLE "leads" ALTER COLUMN "locale" SET DEFAULT 'en';
ALTER TABLE "newsletter_subscribers" ALTER COLUMN "locale" SET DEFAULT 'en';
ALTER TABLE "notifications" ALTER COLUMN "locale" SET DEFAULT 'en';
ALTER TABLE "reviews" ALTER COLUMN "locale" SET DEFAULT 'en';
