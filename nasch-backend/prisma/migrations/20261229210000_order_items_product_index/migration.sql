-- M-72 / D-104: "often bought together" reads a product's order lines.

-- CreateIndex
CREATE INDEX "order_items_productId_idx" ON "order_items"("productId");
