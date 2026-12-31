import { siteConfig } from "@/site.config";
import { openingHoursSpecification } from "./opening-hours";
import type { ShopLocation } from "./shop-location";

/**
 * The public origin of the storefront, for absolute URLs in canonical links,
 * Open Graph, JSON-LD and the sitemap. Server-side only (SITE_URL).
 */
export const SITE_URL = (
  process.env.SITE_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

export const absolute = (path: string) =>
  `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * The canonical link for one page. Query strings (filters, sort, page) are
 * never part of it: a filtered listing points at the listing.
 */
export const canonical = (path: string) => ({ canonical: path });

/**
 * Robots metadata for a page staff kept out of search engines (D-84):
 * not indexed, but its links are still followed. Nothing when indexable.
 */
export const noindexRobots = (noindex: boolean | undefined) =>
  noindex ? { robots: { index: false, follow: true } } : {};

/** schema.org BreadcrumbList from (name, path) pairs, absolute URLs. */
export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absolute(it.path),
    })),
  };
}

/**
 * JSON for a `<script type="application/ld+json">`. `<` is escaped so a
 * product name can never close the script tag.
 */
export const jsonLdScript = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * An absolute address for a picture. Media served from the bucket is already
 * absolute; a site path (local development, tests) is made absolute here, as
 * search engines and shopping feeds need.
 */
export const absoluteUrl = (u: string) =>
  /^https?:\/\//i.test(u) ? u : absolute(u);

/** Public store settings the Organization block may use (all optional). */
export interface StoreContact {
  name?: string | null;
  supportPhone?: string | null;
  supportEmail?: string | null;
}

const filled = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t : undefined;
};

/**
 * schema.org Organization for the home page. Contact details appear only when
 * the owner has set them in the console; nothing is invented. The name falls
 * back to the brand. With a shop address set (D-87) it is a Bakery (the
 * nearest LocalBusiness kind for cakes, pastries and confectionery) carrying
 * the address, opening hours and map, which the footer also shows.
 */
export function organizationJsonLd(
  store: StoreContact,
  /** The social profiles staff set (D-77): `sameAs` ties them to the brand. */
  profiles: string[] = [],
  shop: ShopLocation | null = null,
) {
  const telephone = filled(store.supportPhone);
  const email = filled(store.supportEmail);
  return {
    "@context": "https://schema.org",
    "@type": shop ? "Bakery" : "Organization",
    name: filled(store.name) ?? siteConfig.brand.name,
    url: absolute("/"),
    ...(profiles.length ? { sameAs: profiles } : {}),
    ...(shop
      ? {
          image: absolute(DEFAULT_OG_IMAGE.url),
          address: {
            "@type": "PostalAddress",
            streetAddress: shop.streetAddress,
            addressLocality: shop.city,
            ...(shop.postalCode ? { postalCode: shop.postalCode } : {}),
            addressCountry: "BD",
          },
          ...(telephone ? { telephone } : {}),
          ...(shop.hours
            ? {
                openingHoursSpecification: openingHoursSpecification(
                  shop.hours,
                ),
              }
            : {}),
          ...(shop.mapUrl ? { hasMap: shop.mapUrl } : {}),
        }
      : {}),
    ...(telephone || email
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer service",
            areaServed: "BD",
            availableLanguage: ["en"],
            ...(telephone ? { telephone } : {}),
            ...(email ? { email } : {}),
          },
        }
      : {}),
  };
}

/**
 * The shared-link picture used when a page has none (app/opengraph-image.tsx).
 * Next drops the file-convention image as soon as a page sets its own
 * `openGraph`, so every page that does passes its picture through `ogImages`.
 */
export const DEFAULT_OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: `${siteConfig.brand.name}: a little bite of delight`,
};

export const ogImages = (src: string | null | undefined) =>
  src ? [src] : [DEFAULT_OG_IMAGE];

/**
 * schema.org WebSite for the home page: tells search engines the site's name
 * (shown above results). No SearchAction: Google retired the sitelinks
 * search box in 2024.
 */
export function websiteJsonLd(name?: string | null) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: filled(name) ?? siteConfig.brand.name,
    url: absolute("/"),
  };
}

/** What the product structured data needs from the product page's data. */
export interface ProductForJsonLd {
  slug: string;
  name: string;
  shortDescription: string | null;
  metaDescription: string | null;
  fulfilmentMode: "STOCKED" | "MADE_TO_ORDER";
  shelfLifeDays: number | null;
  defaultVariantId: string;
  images: { url: string }[];
  variants: {
    id: string;
    sku: string;
    price: string;
    compareAtPrice: string | null;
    onSale: boolean;
    saleEndsAt: string | null;
    inStock: boolean;
  }[];
  rating: { average: string | null; count: number };
}

export interface ReviewForJsonLd {
  rating: number;
  title: string | null;
  body: string;
  author: string;
  createdAt: string;
}

/** The shop's general delivery fee (`GET /shipping/summary`). */
export interface DeliverySummary {
  standardFee: string | null;
  freeOverSubtotal: string | null;
  minFee: string;
  maxFee: string;
}

export interface ProductJsonLdContext {
  /** Approved reviews already shown on the page (first page). */
  reviews?: ReviewForJsonLd[];
  delivery?: DeliverySummary | null;
  /** `returns.windowDays`; null when the setting could not be read. */
  returnsWindowDays?: number | null;
}

/**
 * Perishables come back only when damaged or wrong (D-31): made to order, or
 * a shelf life of 14 days or less. Search engines are told returns are not
 * accepted for them, which is what a shopper who changed their mind finds.
 */
export const isPerishable = (p: {
  fulfilmentMode: string;
  shelfLifeDays: number | null;
}) =>
  p.fulfilmentMode === "MADE_TO_ORDER" ||
  (p.shelfLifeDays !== null && p.shelfLifeDays <= 14);

const SCHEMA = "https://schema.org/";
/** Reviews in the structured data: a handful is plenty. */
const MAX_REVIEWS = 5;

/**
 * schema.org Product for a product page: one Offer per variant at the price
 * the page shows (`PricingService`, campaigns included), the struck-through
 * price while on sale and when the sale ends, delivery and return terms from
 * the shop's own settings, and approved reviews. Anything the shop has not
 * set is left out rather than guessed.
 */
export function productJsonLd(
  p: ProductForJsonLd,
  ctx: ProductJsonLdContext = {},
) {
  const url = absolute(`/product/${p.slug}`);
  const def = p.variants.find((v) => v.id === p.defaultVariantId);
  const shipping = ctx.delivery?.standardFee
    ? {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: ctx.delivery.standardFee,
          currency: "BDT",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "BD",
        },
      }
    : null;
  const returnDays = ctx.returnsWindowDays;
  const returns =
    returnDays == null
      ? null
      : {
          "@type": "MerchantReturnPolicy",
          applicableCountry: "BD",
          ...(isPerishable(p) || returnDays === 0
            ? { returnPolicyCategory: `${SCHEMA}MerchantReturnNotPermitted` }
            : {
                returnPolicyCategory: `${SCHEMA}MerchantReturnFiniteReturnWindow`,
                merchantReturnDays: returnDays,
              }),
        };
  const availability = (inStock: boolean) =>
    !inStock
      ? `${SCHEMA}OutOfStock`
      : p.fulfilmentMode === "MADE_TO_ORDER"
        ? `${SCHEMA}MadeToOrder`
        : `${SCHEMA}InStock`;

  const offers = p.variants.map((v) => ({
    "@type": "Offer",
    url,
    sku: v.sku,
    price: v.price,
    priceCurrency: "BDT",
    itemCondition: `${SCHEMA}NewCondition`,
    availability: availability(v.inStock),
    // A campaign price is valid until the campaign ends (date only).
    ...(v.onSale && v.saleEndsAt
      ? { priceValidUntil: v.saleEndsAt.slice(0, 10) }
      : {}),
    ...(v.onSale && v.compareAtPrice
      ? {
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            priceType: `${SCHEMA}StrikethroughPrice`,
            price: v.compareAtPrice,
            priceCurrency: "BDT",
          },
        }
      : {}),
    ...(shipping ? { shippingDetails: shipping } : {}),
    ...(returns ? { hasMerchantReturnPolicy: returns } : {}),
  }));

  const rated = Boolean(p.rating.count && p.rating.average);
  const reviews = rated ? (ctx.reviews ?? []).slice(0, MAX_REVIEWS) : [];

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.metaDescription ?? p.shortDescription ?? undefined,
    image: p.images.map((i) => absoluteUrl(i.url)),
    url,
    sku: (def ?? p.variants[0])?.sku,
    brand: { "@type": "Brand", name: siteConfig.brand.name },
    offers,
    // Only approved reviews count, and only when there are some.
    ...(rated
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: p.rating.average,
            reviewCount: p.rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(reviews.length
      ? {
          review: reviews.map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.author },
            datePublished: r.createdAt.slice(0, 10),
            ...(r.title ? { name: r.title } : {}),
            reviewBody: r.body,
            reviewRating: {
              "@type": "Rating",
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
  };
}
