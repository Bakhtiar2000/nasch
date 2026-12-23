"use client";

import { useMemo, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { formatDhakaDateTime, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductDetail } from "@/lib/catalogue/types";
import {
  axesOf,
  choose,
  findVariant,
  isReachable,
  selectionOf,
} from "@/lib/catalogue/variants";
import { AddToCart } from "@/components/cart/add-to-cart";
import { BackInStockButton, WishlistButton } from "./save-buttons";
import { ProductImage } from "./product-image";

/** Gallery + variant picker. Price, stock and photos follow the chosen variant. */
export function ProductPurchase({ product }: { product: ProductDetail }) {
  const { locale, t } = useLocale();
  const axes = useMemo(() => axesOf(product.variants), [product.variants]);
  const initial =
    product.variants.find((v) => v.id === product.defaultVariantId) ??
    product.variants[0];
  const [sel, setSel] = useState<Record<string, string>>(selectionOf(initial));
  const variant = findVariant(product.variants, sel) ?? initial;

  const gallery = product.images;
  const variantFirst = gallery.findIndex((i) => i.variantId === variant.id);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = gallery[picked ?? (variantFirst >= 0 ? variantFirst : 0)];

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        <ProductImage
          src={shown?.url ?? null}
          alt={shown?.alt ?? product.name}
          load="lcp"
          sizes="(min-width: 768px) 50vw, 100vw"
          className="rounded-lg"
        />
        {gallery.length > 1 ? (
          <ul className="mt-3 flex gap-2 overflow-x-auto" aria-label="Photos">
            {gallery.map((img, i) => (
              <li key={img.url + i}>
                <button
                  type="button"
                  onClick={() => setPicked(i)}
                  aria-label={img.alt}
                  aria-current={img === shown}
                  className={cn(
                    "block w-16 overflow-hidden rounded border-2",
                    img === shown ? "border-cocoa" : "border-transparent",
                  )}
                >
                  <ProductImage src={img.url} alt="" sizes="64px" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="space-y-5">
        <div>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span
              className="text-3xl font-semibold text-cocoa"
              aria-live="polite"
            >
              {formatMoney(variant.price, locale)}
            </span>
            {variant.compareAtPrice ? (
              <s className="text-cocoa/60">
                {formatMoney(variant.compareAtPrice, locale)}
              </s>
            ) : null}
            {variant.onSale ? (
              <span className="rounded bg-burgundy px-2 py-0.5 text-xs text-ivory">
                {t.shop.sale}
              </span>
            ) : null}
          </p>
          {variant.saleEndsAt ? (
            <p className="mt-1 text-sm text-burgundy">
              {t.shop.saleEnds.replace(
                "{when}",
                formatDhakaDateTime(variant.saleEndsAt, locale),
              )}
            </p>
          ) : null}
          <p className="mt-1 text-sm" role="status">
            {product.fulfilmentMode === "MADE_TO_ORDER" ? (
              <span className="text-cocoa/80">
                {t.shop.madeToOrder} ·{" "}
                {t.shop.leadTime.replace(
                  "{hours}",
                  String(product.leadTimeHours),
                )}
              </span>
            ) : !variant.inStock ? (
              <span className="font-medium text-burgundy">
                {t.shop.outOfStock}
              </span>
            ) : variant.lowStock ? (
              <span className="font-medium text-burgundy">
                {t.shop.lowStock}
              </span>
            ) : null}
          </p>
        </div>

        {axes.map((axis) => (
          <fieldset key={axis.key}>
            <legend className="mb-2 text-sm font-medium">
              {axis.name}:{" "}
              <span className="font-normal text-cocoa/80">
                {axis.options.find((o) => o.value === sel[axis.key])?.label}
              </span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {axis.options.map((o) => {
                const on = sel[axis.key] === o.value;
                const reachable = isReachable(
                  product.variants,
                  sel,
                  axis.key,
                  o.value,
                );
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      setSel((s) =>
                        choose(product.variants, s, axis.key, o.value),
                      );
                      setPicked(null);
                    }}
                    className={cn(
                      "min-h-11 rounded-md border px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy",
                      on
                        ? "border-cocoa bg-cocoa text-ivory"
                        : "border-biscuit bg-ivory hover:bg-biscuit/30",
                      !reachable && !on && "opacity-60",
                    )}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}

        <AddToCart
          key={variant.id}
          variantId={variant.id}
          available={
            product.fulfilmentMode === "MADE_TO_ORDER" || variant.inStock
          }
          max={10}
        />
        {product.fulfilmentMode !== "MADE_TO_ORDER" && !variant.inStock ? (
          <BackInStockButton
            key={`alert-${variant.id}`}
            variantId={variant.id}
            slug={product.slug}
          />
        ) : null}
        <WishlistButton productId={product.id} slug={product.slug} />
        <p className="text-xs text-cocoa/60">
          {t.shop.sku}: {variant.sku}
        </p>
      </div>
    </div>
  );
}
