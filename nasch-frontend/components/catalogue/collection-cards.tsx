import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CollectionView } from "@/lib/catalogue/types";
import { cn } from "@/lib/utils";
import { ProductImage } from "./product-image";

/** Collections as picture cards with their name over a cocoa veil. */
export function CollectionCards({
  collections,
  headingLevel = 3,
  carousel,
}: {
  collections: CollectionView[];
  /** 2 on the collections page (under its h1), 3 inside a home section. */
  headingLevel?: 2 | 3;
  /** On a phone, a sideways swipe instead of a tall stack (the homepage). */
  carousel?: boolean;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul
      className={cn(
        "sm:grid-cols-2 sm:gap-6 lg:grid-cols-3",
        carousel ? "snap-row" : "grid gap-6",
      )}
    >
      {collections.map((c) => (
        <li
          key={c.slug}
          data-chunk-card
          className={carousel ? undefined : "reveal"}
        >
          <Link
            href={`/collection/${c.slug}`}
            className="group relative block overflow-hidden rounded-3xl bg-cocoa text-ivory shadow-soft transition-[box-shadow,transform] duration-500 ease-soft hover:-translate-y-1 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-burgundy"
          >
            {c.imageUrl ? (
              <ProductImage
                src={c.imageUrl}
                alt=""
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                className="aspect-[4/3] opacity-80 transition-[transform,opacity] duration-700 ease-soft group-hover:scale-[1.05] group-hover:opacity-90"
              />
            ) : (
              <div
                aria-hidden
                className="aspect-[4/3] bg-[radial-gradient(ellipse_at_70%_20%,color-mix(in_oklab,var(--brand-caramel)_45%,transparent),transparent_65%)]"
              />
            )}
            <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-cocoa/90 via-cocoa/30 to-transparent p-6">
              <H className="font-display text-3xl font-semibold leading-tight">
                {c.name}
              </H>
              {c.description ? (
                <p className="mt-1 line-clamp-2 text-sm text-ivory/85">
                  {c.description}
                </p>
              ) : null}
              <ArrowRight
                aria-hidden
                className="mt-3 size-5 text-gold transition-transform duration-500 ease-soft group-hover:translate-x-1.5"
              />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
