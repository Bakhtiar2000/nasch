import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { ProductPurchase } from "@/components/catalogue/product-purchase";
import { ProductReviews } from "@/components/catalogue/product-reviews";
import { RecentlyViewed } from "@/components/catalogue/recently-viewed";
import { getProduct } from "@/lib/catalogue/server";
import { isLocale, localePath } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import {
  breadcrumbJsonLd,
  jsonLdScript,
  localeAlternates,
  ogImages,
} from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/product/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const p = await getProduct(slug, lang);
  if (!p) return {};
  return {
    title: p.metaTitle ?? p.name,
    description: p.metaDescription ?? undefined,
    alternates: localeAlternates(`/product/${slug}`, lang),
    openGraph: {
      title: p.name,
      description: p.metaDescription ?? undefined,
      images: ogImages(p.image),
    },
  };
}

async function Content({ params }: PageProps<"/[lang]/product/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const p = await getProduct(slug, lang);
  if (!p) return redirectOrNotFound(lang, `/product/${slug}`);
  const t = getMessages(lang);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.metaDescription ?? p.shortDescription ?? undefined,
    image: p.images.map((i) => i.url),
    sku: p.variants[0]?.sku,
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      price: v.price,
      priceCurrency: "BDT",
      availability: v.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    })),
    // Only approved reviews count, and only when there are some.
    ...(p.rating?.count && p.rating.average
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
  };

  return (
    <main>
      <nav
        aria-label={t.shop.breadcrumb}
        className="mb-4 text-sm text-cocoa/70"
      >
        <Link href={localePath(lang, "/shop")} className="hover:underline">
          {t.shop.all}
        </Link>
        {p.breadcrumb.map((b) => (
          <span key={b.slug}>
            {" / "}
            <Link
              href={localePath(lang, `/category/${b.slug}`)}
              className="hover:underline"
            >
              {b.name}
            </Link>
          </span>
        ))}
      </nav>
      <h1 className="mb-6 font-display text-4xl font-semibold">{p.name}</h1>
      {p.shortDescription ? (
        <p className="-mt-3 mb-6 max-w-2xl text-cocoa/80">
          {p.shortDescription}
        </p>
      ) : null}

      <TrackOnView name="view_item" productId={p.id} locale={lang} />
      <ProductPurchase product={p} />

      <div className="mt-12 grid gap-10 md:grid-cols-2">
        {p.description ? (
          <section>
            <h2 className="mb-2 font-display text-2xl font-semibold">
              {t.shop.description}
            </h2>
            <p className="whitespace-pre-line text-cocoa/90">{p.description}</p>
          </section>
        ) : null}
        <section>
          <h2 className="mb-2 font-display text-2xl font-semibold">
            {t.shop.details}
          </h2>
          <dl className="divide-y divide-biscuit/60 text-sm">
            {p.attributes.map((a) => (
              <div key={a.key} className="grid grid-cols-3 gap-2 py-2">
                <dt className="text-cocoa/70">{a.name}</dt>
                <dd className="col-span-2">
                  {a.values.join(", ")}
                  {a.unit && a.kind === "NUMBER" ? ` ${a.unit}` : ""}
                </dd>
              </div>
            ))}
            {p.shelfLifeDays ? (
              <div className="grid grid-cols-3 gap-2 py-2">
                <dt className="text-cocoa/70">{t.shop.shelfLife}</dt>
                <dd className="col-span-2">
                  {p.shelfLifeDays} {t.shop.days}
                </dd>
              </div>
            ) : null}
            {p.storageInstructions ? (
              <div className="grid grid-cols-3 gap-2 py-2">
                <dt className="text-cocoa/70">{t.shop.storage}</dt>
                <dd className="col-span-2">{p.storageInstructions}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      </div>

      <ProductReviews slug={slug} locale={lang} />
      <RecentlyViewed current={p.slug} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: t.shop.all, path: localePath(lang, "/shop") },
              ...p.breadcrumb.map((b) => ({
                name: b.name,
                path: localePath(lang, `/category/${b.slug}`),
              })),
              { name: p.name, path: localePath(lang, `/product/${slug}`) },
            ]),
          ),
        }}
      />
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/product/[slug]">) {
  return (
    <Suspense
      fallback={
        <div
          aria-hidden
          className="h-96 animate-pulse rounded-lg bg-biscuit/30"
        />
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
