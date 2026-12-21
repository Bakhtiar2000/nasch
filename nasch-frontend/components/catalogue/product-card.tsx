import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import type { Messages } from "@/lib/messages";
import type { ProductCard as Card } from "@/lib/catalogue/types";
import { ProductImage } from "./product-image";
import { Price } from "./price";

export function ProductCard({
  p,
  locale,
  t,
}: {
  p: Card;
  locale: Locale;
  t: Messages;
}) {
  return (
    <li className="group">
      <Link
        href={localePath(locale, `/product/${p.slug}`)}
        className="block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burgundy"
      >
        <div className="relative overflow-hidden rounded-lg border border-biscuit/60">
          <ProductImage
            src={p.image}
            alt={p.name}
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {p.onSale ? (
            <span className="absolute left-2 top-2 rounded bg-burgundy px-2 py-0.5 text-xs font-medium text-ivory">
              {t.shop.sale}
            </span>
          ) : null}
          {!p.inStock ? (
            <span className="absolute inset-x-0 bottom-0 bg-cocoa/85 py-1 text-center text-xs text-ivory">
              {t.shop.outOfStock}
            </span>
          ) : null}
        </div>
        <h3 className="mt-3 line-clamp-2 font-medium text-cocoa">{p.name}</h3>
        <p className="text-sm text-cocoa/70">{p.category.name}</p>
        <Price
          price={p.price}
          compareAt={p.compareAtPrice}
          from={p.priceFrom}
          fromLabel={t.shop.from}
          locale={locale}
          className="mt-1"
        />
      </Link>
    </li>
  );
}

export function ProductGrid({
  products,
  locale,
  t,
}: {
  products: Card[];
  locale: Locale;
  t: Messages;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} locale={locale} t={t} />
      ))}
    </ul>
  );
}
