-- CreateEnum
CREATE TYPE "MenuPlacement" AS ENUM ('HEADER', 'FOOTER');

-- CreateTable
CREATE TABLE "menu_items" (
    "id" TEXT NOT NULL,
    "menu" "MenuPlacement" NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "labelBn" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "menu_items_menu_sortOrder_key" ON "menu_items"("menu", "sortOrder");


-- Hand-written (D-58): labels are never blank, positions start at 0 and stay
-- small, and a link is a site path or an https address (the API checks the
-- details; this keeps a hand-edited row from putting javascript: in a menu).
ALTER TABLE "menu_items"
  ADD CONSTRAINT "menu_items_labels_check"
    CHECK (btrim("labelBn") <> '' AND btrim("labelEn") <> ''),
  ADD CONSTRAINT "menu_items_order_check"
    CHECK ("sortOrder" >= 0 AND "sortOrder" < 20),
  ADD CONSTRAINT "menu_items_href_check"
    CHECK ("href" ~ '^(/|https://)' AND length("href") <= 500);
