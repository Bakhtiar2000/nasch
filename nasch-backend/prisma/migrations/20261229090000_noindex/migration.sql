-- D-84: staff can keep a product, collection, page or post out of search
-- engines (robots noindex, left out of the sitemap). Additive, default off.

ALTER TABLE "products" ADD COLUMN "noindex" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "collections" ADD COLUMN "noindex" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "content_pages" ADD COLUMN "noindex" BOOLEAN NOT NULL DEFAULT false;
