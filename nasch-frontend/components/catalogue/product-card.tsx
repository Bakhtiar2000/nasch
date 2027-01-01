import { ViewTransition } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Messages } from "@/lib/messages";
import type { ProductCard as Card } from "@/lib/catalogue/types";
import { siteConfig } from "@/site.config";
import { ProductBadges } from "./product-badges";
import { ProductImage, type ImageLoad } from "./product-image";
import { Price } from "./price";

/** The name both a card's photo and the product page's photo share, so one morphs into the other. */
export const photoTransitionName = (slug: string) => `product-photo-${slug}`;

export function ProductCard({
  p,
  t,
  load,
  morph,
}: {
  p: Card;
  t: Messages;
  load?: ImageLoad;
  /** Morph this photo into the product page's (one grid per page only: names must be unique). */
  morph?: boolean;
}) {
  const photo = (
    <ProductImage
      src={p.image}
      alt={p.name}
      load={load}
      className="transition-transform duration-700 ease-soft group-hover:scale-[1.05]"
    />
  );
  return (
    <li data-chunk-card className="group reveal">
      <Link
        href={`/product/${p.slug}`}
        className="block rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burgundy"
      >
        <div className="relative overflow-hidden rounded-3xl bg-ivory shadow-soft ring-1 ring-biscuit/40 transition-[box-shadow,transform] duration-500 ease-soft group-hover:-translate-y-1 group-hover:shadow-lift">
          {morph ? (
            <ViewTransition
              name={photoTransitionName(p.slug)}
              share="morph"
              default="none"
            >
              {photo}
            </ViewTransition>
          ) : (
            photo
          )}
          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <div className="flex flex-col items-start gap-1.5">
              {p.onSale ? (
                <span className="badge-shine rounded-full bg-burgundy px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-wider text-ivory shadow-soft">
                  {t.shop.sale}
                </span>
              ) : null}
              <ProductBadges
                badges={p.badges}
                max={p.onSale ? 1 : 2}
                className="flex-col items-start"
              />
            </div>
            <span
              aria-hidden
              className="flex size-9 translate-y-1 items-center justify-center rounded-full bg-ivory/90 text-cocoa opacity-0 shadow-soft backdrop-blur transition-all duration-500 ease-soft group-hover:translate-y-0 group-hover:opacity-100"
            >
              <ArrowUpRight className="size-4" />
            </span>
          </div>
          {!p.inStock ? (
            <span className="absolute inset-x-3 bottom-3 rounded-full bg-cocoa/85 py-1.5 text-center text-xs font-medium text-ivory backdrop-blur">
              {t.shop.outOfStock}
            </span>
          ) : null}
        </div>
        <div className="px-1 pt-4">
          <h3 className="line-clamp-2 font-display text-xl font-semibold leading-snug text-cocoa">
            {p.name}
          </h3>
          {siteConfig.catalogue.categories ? (
            <p className="mt-0.5 text-sm text-cocoa/70">{p.category.name}</p>
          ) : p.shortDescription ? (
            <p className="mt-0.5 line-clamp-1 text-sm text-cocoa/70">
              {p.shortDescription}
            </p>
          ) : null}
          <Price
            price={p.price}
            compareAt={p.compareAtPrice}
            from={p.priceFrom}
            fromLabel={t.shop.from}
            className="mt-2"
          />
        </div>
      </Link>
    </li>
  );
}

export function ProductGrid({
  products,
  t,
  aboveFold,
  morph,
}: {
  products: Card[];
  t: Messages;
  /** The grid starts in the first screen: its first row loads at once (D-63). */
  aboveFold?: boolean;
  /** Photos morph into the product page (see ProductCard). */
  morph?: boolean;
}) {
  // Two columns on a phone, up to four on a wide screen.
  const loadOf = (i: number): ImageLoad | undefined =>
    !aboveFold ? undefined : i < 2 ? "high" : i < 4 ? "eager" : undefined;
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} p={p} t={t} load={loadOf(i)} morph={morph} />
      ))}
    </ul>
  );
}
