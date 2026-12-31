import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { ProductPurchase } from "@/components/catalogue/product-purchase";
import { ProductQuestions } from "@/components/catalogue/product-questions";
import { ProductReviews } from "@/components/catalogue/product-reviews";
import { RecentlyViewed } from "@/components/catalogue/recently-viewed";
import { BoughtTogether } from "@/components/catalogue/bought-together";
import {
  getDeliverySummary,
  getProduct,
  getReviews,
} from "@/lib/catalogue/server";
import { getReturnsWindowDays } from "@/lib/settings/server";
import type { ProductDetail } from "@/lib/catalogue/types";
import { siteConfig } from "@/site.config";
import {
  jsonLdScript,
  canonical,
  noindexRobots,
  ogImages,
  productJsonLd,
} from "@/lib/seo";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ProductBadges } from "@/components/catalogue/product-badges";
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
    ...noindexRobots(p.noindex),
    openGraph: {
      title: p.name,
      description: p.metaDescription ?? undefined,
      images: ogImages(p.image),
    },
  };
}

/**
 * The product's structured data. Reviews, delivery and returns enrich it; it
 * streams after the page (never holding back the photo), and any of them
 * failing only leaves its part out.
 */
async function ProductJsonLd({ product: p }: { product: ProductDetail }) {
  const [reviews, delivery, returnsWindowDays] = await Promise.all([
    getReviews(p.slug).catch(() => null),
    getDeliverySummary(),
    getReturnsWindowDays(),
  ]);
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: jsonLdScript(
          productJsonLd(p, {
            reviews: reviews?.reviews ?? [],
            delivery,
            returnsWindowDays,
          }),
        ),
      }}
    />
  );
}

async function Content({ params }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return redirectOrNotFound(`/product/${slug}`);

  // One category at launch (site.config.ts): the trail is just the shop.
  const trail = siteConfig.catalogue.categories ? p.breadcrumb : [];
  return (
    <main>
      <TrackOnView name="view_item" productId={p.id} />
      <ProductPurchase
        product={p}
        header={
          <>
            <Breadcrumbs
              jsonLd
              className="mb-4"
              items={[
                { label: t.shop.all, href: "/shop" },
                ...trail.map((c) => ({
                  label: c.name,
                  href: `/category/${c.slug}`,
                })),
                { label: p.name, href: `/product/${slug}` },
              ]}
            />
            <ProductBadges badges={p.badges} size="md" className="mb-3" />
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

      <BoughtTogether slug={p.slug} />
      <ProductReviews slug={slug} />
      <ProductQuestions slug={slug} />
      <RecentlyViewed current={p.slug} />

      <Suspense fallback={null}>
        <ProductJsonLd product={p} />
      </Suspense>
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
