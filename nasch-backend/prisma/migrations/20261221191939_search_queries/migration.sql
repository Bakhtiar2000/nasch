-- CreateTable
CREATE TABLE "search_queries" (
    "id" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "locale" "Locale" NOT NULL,
    "resultCount" INTEGER NOT NULL,
    "clickedProductId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_queries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "search_queries_createdAt_idx" ON "search_queries"("createdAt");

-- CreateIndex
CREATE INDEX "search_queries_query_idx" ON "search_queries"("query");

-- Typo-tolerant search over names (Bengali has no stemmer; trigrams do the work). D-16.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "product_translations_name_trgm" ON "product_translations" USING gin (lower("name") gin_trgm_ops);
CREATE INDEX "product_variants_sku_trgm" ON "product_variants" USING gin (upper("sku") gin_trgm_ops);
