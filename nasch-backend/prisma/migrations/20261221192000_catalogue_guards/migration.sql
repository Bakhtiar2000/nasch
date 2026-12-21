-- At most one default variant per product (the service guarantees at least one).
CREATE UNIQUE INDEX "product_variants_one_default" ON "product_variants" ("productId") WHERE "isDefault";

-- Money and stock can never be negative, whatever the writer.
ALTER TABLE "product_variants"
  ADD CONSTRAINT "product_variants_price_nonneg" CHECK ("price" >= 0),
  ADD CONSTRAINT "product_variants_compare_nonneg" CHECK ("compareAtPrice" IS NULL OR "compareAtPrice" >= 0),
  ADD CONSTRAINT "product_variants_cost_nonneg" CHECK ("costPrice" IS NULL OR "costPrice" >= 0),
  ADD CONSTRAINT "product_variants_stock_nonneg" CHECK ("stockQuantity" IS NULL OR "stockQuantity" >= 0);

-- A category is never its own parent (deeper cycles are refused by the service).
ALTER TABLE "categories" ADD CONSTRAINT "categories_not_own_parent" CHECK ("parentId" IS NULL OR "parentId" <> "id");

-- A product's attribute value holds exactly one kind of value.
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_one_value"
  CHECK ((("optionId" IS NOT NULL)::int + ("valueNumber" IS NOT NULL)::int + ("valueText" IS NOT NULL)::int + ("valueBool" IS NOT NULL)::int) = 1);

-- The same option is not attached to the same product twice.
CREATE UNIQUE INDEX "product_attribute_values_option_once" ON "product_attribute_values" ("productId", "attributeId", "optionId") WHERE "optionId" IS NOT NULL;
