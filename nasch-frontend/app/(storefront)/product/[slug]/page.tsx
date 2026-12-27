import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import Link from "next/link";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { ProductPurchase } from "@/components/catalogue/product-purchase";
import { ProductReviews } from "@/components/catalogue/product-reviews";
import { RecentlyViewed } from "@/components/catalogue/recently-viewed";
import { getProduct } from "@/lib/catalogue/server";
import { siteConfig } from "@/site.config";
import { breadcrumbJsonLd, jsonLdScript, canonical, ogImages } from "@/lib/seo";
import { t } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return {};
  return {
    title: p.metaTitle ?? p.name,
    description: p.metaDescription ?? undefined,
    alternates: canonical(`/product/${slug}`),
    openGraph: {
      title: p.name,
      description: p.metaDescription ?? undefined,
      images: ogImages(p.image),
    },
  };
}

async function Content({ params }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return redirectOrNotFound(`/product/${slug}`);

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

  // One category at launch (site.config.ts): the trail is just the shop.
  const trail = siteConfig.catalogue.categories ? p.breadcrumb : [];
  return (
    <main>
      <TrackOnView name="view_item" productId={p.id} />
      <ProductPurchase
        product={p}
        header={
          <>
            <nav
              aria-label={t.shop.breadcrumb}
              className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-cocoa/70"
            >
              <Link href="/shop" className="link-draw">
                {t.shop.all}
              </Link>
              {trail.map((b) => (
                <span key={b.slug} className="flex items-center gap-1.5">
                  <span aria-hidden>/</span>
                  <Link href={`/category/${b.slug}`} className="link-draw">
                    {b.name}
                  </Link>
                </span>
              ))}
            </nav>
            <h1 className="text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
              {p.name}
            </h1>
            {p.shortDescription ? (
              <p className="mt-3 max-w-xl text-lg leading-relaxed text-cocoa/80">
                {p.shortDescription}
              </p>
            ) : null}
          </>
        }
      />

      <div className="reveal mt-20 grid gap-12 border-t border-biscuit/60 pt-12 md:grid-cols-2">
        {p.description ? (
          <section>
            <h2 className="mb-4 font-display text-3xl font-semibold">
              {t.shop.description}
            </h2>
            <p className="whitespace-pre-line leading-relaxed text-cocoa/90">
              {p.description}
            </p>
          </section>
        ) : null}
        <section>
          <h2 className="mb-4 font-display text-3xl font-semibold">
            {t.shop.details}
          </h2>
          <dl className="divide-y divide-biscuit/60 rounded-3xl border border-biscuit/60 bg-ivory px-5 text-sm">
            {p.attributes.map((a) => (
              <div key={a.key} className="grid grid-cols-3 gap-2 py-3">
                <dt className="text-cocoa/70">{a.name}</dt>
                <dd className="col-span-2">
                  {a.values.join(", ")}
                  {a.unit && a.kind === "NUMBER" ? ` ${a.unit}` : ""}
                </dd>
              </div>
            ))}
            {p.shelfLifeDays ? (
              <div className="grid grid-cols-3 gap-2 py-3">
                <dt className="text-cocoa/70">{t.shop.shelfLife}</dt>
                <dd className="col-span-2">
                  {p.shelfLifeDays} {t.shop.days}
                </dd>
              </div>
            ) : null}
            {p.storageInstructions ? (
              <div className="grid grid-cols-3 gap-2 py-3">
                <dt className="text-cocoa/70">{t.shop.storage}</dt>
                <dd className="col-span-2">{p.storageInstructions}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      </div>

      <ProductReviews slug={slug} />
      <RecentlyViewed current={p.slug} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(jsonLd),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            breadcrumbJsonLd([
              { name: t.shop.all, path: "/shop" },
              ...trail.map((b) => ({
                name: b.name,
                path: `/category/${b.slug}`,
              })),
              { name: p.name, path: `/product/${slug}` },
            ]),
          ),
        }}
      />
    </main>
  );
}

export default function Page(props: PageProps<"/product/[slug]">) {
  return (
    <Suspense
      fallback={
        <div aria-hidden className="grid gap-10 md:grid-cols-2">
          <div className="shimmer aspect-square rounded-3xl" />
          <div className="space-y-4 pt-6">
            <div className="shimmer h-12 w-3/4 rounded-full" />
            <div className="shimmer h-5 w-1/2 rounded-full" />
            <div className="shimmer h-10 w-1/3 rounded-full" />
          </div>
        </div>
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
