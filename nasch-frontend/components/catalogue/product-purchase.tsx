"use client";

import { useMemo, useState, ViewTransition } from "react";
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
import { DeliveryPromiseNote } from "./delivery-promise";
import { ProductImage } from "./product-image";
import { photoTransitionName } from "./product-card";
import { t } from "@/lib/messages";

/** Gallery + variant picker. Price, stock and photos follow the chosen variant. */
export function ProductPurchase({
  product,
  header,
}: {
  product: ProductDetail;
  /** Breadcrumb, name and summary: shown above the price, beside the photos. */
  header?: React.ReactNode;
}) {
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
    <div className="grid gap-10 md:grid-cols-2 lg:gap-16">
      <div className="md:sticky md:top-28 md:self-start">
        {/* The listing card's photo morphs into this one (product-card.tsx). */}
        <ViewTransition
          name={photoTransitionName(product.slug)}
          share="morph"
          default="none"
        >
          <ProductImage
            src={shown?.url ?? null}
            alt={shown?.alt ?? product.name}
            load="lcp"
            sizes="(min-width: 768px) 50vw, 100vw"
            className="rounded-3xl shadow-soft ring-1 ring-biscuit/40"
          />
        </ViewTransition>
        {gallery.length > 1 ? (
          <ul
            className="no-scrollbar mt-4 flex gap-3 overflow-x-auto"
            aria-label="Photos"
          >
            {gallery.map((img, i) => (
              <li key={img.url + i}>
                <button
                  type="button"
                  onClick={() => setPicked(i)}
                  aria-label={img.alt}
                  aria-current={img === shown}
                  className={cn(
                    "block w-20 overflow-hidden rounded-2xl border-2 transition-[border-color,opacity] duration-300",
                    img === shown
                      ? "border-cocoa"
                      : "border-transparent opacity-70 hover:opacity-100",
                  )}
                >
                  <ProductImage src={img.url} alt="" sizes="64px" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="space-y-7 md:pt-4">
        {header ? <div className="animate-rise">{header}</div> : null}
        <div>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span
              className="font-display text-4xl font-semibold text-cocoa"
              aria-live="polite"
            >
              {formatMoney(variant.price)}
            </span>
            {variant.compareAtPrice ? (
              <s className="text-cocoa/60">
                {formatMoney(variant.compareAtPrice)}
              </s>
            ) : null}
            {variant.onSale ? (
              <span className="rounded-full bg-burgundy px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-ivory">
                {t.shop.sale}
              </span>
            ) : null}
          </p>
          {variant.saleEndsAt ? (
            <p className="mt-1 text-sm text-burgundy">
              {t.shop.saleEnds.replace(
                "{when}",
                formatDhakaDateTime(variant.saleEndsAt),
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
                      "min-h-11 rounded-full border px-5 text-sm transition-[background-color,border-color,color,transform] duration-300 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy active:scale-95",
                      on
                        ? "border-cocoa bg-cocoa text-ivory shadow-soft"
                        : "border-biscuit bg-ivory hover:border-cocoa/40",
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
          name={product.name}
          price={formatMoney(variant.price)}
        />
        <DeliveryPromiseNote slug={product.slug} variantId={variant.id} />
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
