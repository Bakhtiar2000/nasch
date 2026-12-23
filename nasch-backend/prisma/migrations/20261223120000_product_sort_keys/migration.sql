-- AlterTable
ALTER TABLE "products" ADD COLUMN     "minPrice" DECIMAL(12,2),
ADD COLUMN     "sortNameBn" TEXT,
ADD COLUMN     "sortNameEn" TEXT,
ADD COLUMN     "sortPrice" DECIMAL(12,2);

-- CreateIndex
CREATE INDEX "products_status_sortNameBn_idx" ON "products"("status", "sortNameBn");

-- CreateIndex
CREATE INDEX "products_status_sortNameEn_idx" ON "products"("status", "sortNameEn");

-- CreateIndex
CREATE INDEX "products_status_sortPrice_idx" ON "products"("status", "sortPrice");


-- Hand-written (R-20, D-60): triggers keep the sort keys current whichever
-- path writes a translation or a variant (API, seeds, a hand fix); then a
-- backfill of every existing product.

-- Names: the language's own name, else the other one (as pickTranslation
-- shows it), trimmed and lower-cased so letter case never decides the order.
CREATE OR REPLACE FUNCTION nasch_product_sort_names(pid TEXT) RETURNS void
LANGUAGE sql AS $$
  UPDATE "products" p SET
    "sortNameBn" = lower(btrim(COALESCE(
      (SELECT t."name" FROM "product_translations" t WHERE t."productId" = pid AND t."locale" = 'bn'),
      (SELECT t."name" FROM "product_translations" t WHERE t."productId" = pid AND t."locale" = 'en')))),
    "sortNameEn" = lower(btrim(COALESCE(
      (SELECT t."name" FROM "product_translations" t WHERE t."productId" = pid AND t."locale" = 'en'),
      (SELECT t."name" FROM "product_translations" t WHERE t."productId" = pid AND t."locale" = 'bn'))))
  WHERE p."id" = pid;
$$;

CREATE OR REPLACE FUNCTION nasch_product_translation_sort() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN
    PERFORM nasch_product_sort_names(NEW."productId");
  END IF;
  IF TG_OP = 'DELETE' OR NEW."productId" IS DISTINCT FROM OLD."productId" THEN
    PERFORM nasch_product_sort_names(OLD."productId");
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER "product_translations_sort_names"
  AFTER INSERT OR DELETE OR UPDATE OF "name", "locale", "productId"
  ON "product_translations"
  FOR EACH ROW EXECUTE FUNCTION nasch_product_translation_sort();

-- Prices: the lowest ACTIVE variant list price. sortPrice follows it here;
-- PricingService then corrects the products a running campaign covers, so
-- right after a price edit a campaign product can sort by its list price for
-- up to a minute.
CREATE OR REPLACE FUNCTION nasch_product_min_price(pid TEXT) RETURNS void
LANGUAGE sql AS $$
  UPDATE "products" p SET "minPrice" = m.price, "sortPrice" = m.price
  FROM (
    SELECT min(v."price") AS price FROM "product_variants" v
    WHERE v."productId" = pid AND v."status" = 'ACTIVE'
  ) m
  WHERE p."id" = pid
    AND (p."minPrice" IS DISTINCT FROM m.price OR p."sortPrice" IS DISTINCT FROM m.price);
$$;

CREATE OR REPLACE FUNCTION nasch_product_variant_price() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN
    PERFORM nasch_product_min_price(NEW."productId");
  END IF;
  IF TG_OP = 'DELETE' OR NEW."productId" IS DISTINCT FROM OLD."productId" THEN
    PERFORM nasch_product_min_price(OLD."productId");
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER "product_variants_min_price"
  AFTER INSERT OR DELETE OR UPDATE OF "price", "status", "productId"
  ON "product_variants"
  FOR EACH ROW EXECUTE FUNCTION nasch_product_variant_price();

-- Backfill.
UPDATE "products" p SET
  "sortNameBn" = lower(btrim(COALESCE(bn."name", en."name"))),
  "sortNameEn" = lower(btrim(COALESCE(en."name", bn."name")))
FROM "products" q
LEFT JOIN "product_translations" bn ON bn."productId" = q."id" AND bn."locale" = 'bn'
LEFT JOIN "product_translations" en ON en."productId" = q."id" AND en."locale" = 'en'
WHERE p."id" = q."id";

UPDATE "products" p SET "minPrice" = m.price, "sortPrice" = m.price
FROM (
  SELECT v."productId", min(v."price") AS price FROM "product_variants" v
  WHERE v."status" = 'ACTIVE' GROUP BY v."productId"
) m
WHERE p."id" = m."productId";
