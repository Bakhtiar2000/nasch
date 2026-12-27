import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ProductGrid } from "@/components/catalogue/product-card";
import { ProductImage } from "@/components/catalogue/product-image";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { PostCards } from "@/components/content/post-cards";
import { NewsletterSignup } from "@/components/newsletter";
import { RuntimeOnly } from "@/components/runtime-only";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import {
  ChocolateDrip,
  FloatingChocolates,
  SectionHeading,
} from "@/components/brand/decor";
import { CollectionCards } from "@/components/catalogue/collection-cards";
import { siteConfig } from "@/site.config";
import {
  getCategoryTree,
  getCollections,
  getProducts,
} from "@/lib/catalogue/server";
import { DEFAULT_HOME, getHome } from "@/lib/content/server";
import type { HomeSectionKey, PublicBanner } from "@/lib/content/types";
import { getStoreContact } from "@/lib/settings/server";
import { jsonLdScript, canonical, organizationJsonLd } from "@/lib/seo";
import { t } from "@/lib/messages";

export const metadata: Metadata = { alternates: canonical("/") };

function Hero({ banner }: { banner: PublicBanner | null }) {
  const title = banner?.title ?? t.home.heroTitle;
  const text = banner ? banner.text : t.home.heroText;
  const cta = banner ? banner.cta : t.home.heroCta;
  const href = banner ? banner.href : "/shop";
  return (
    <section className="full-bleed relative -mt-8">
      <div className="relative isolate overflow-hidden bg-cocoa text-ivory">
        {banner?.imageUrl ? (
          <>
            <ProductImage
              src={banner.imageUrl}
              alt=""
              load="lcp"
              sizes="100vw"
              className="absolute inset-0 -z-10 aspect-auto h-full w-full motion-safe:animate-[kenburns_20s_ease-out_both]"
            />
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-linear-to-r from-cocoa via-cocoa/75 to-cocoa/10"
            />
            {/* The bottom meets the drip in solid cocoa. */}
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 -z-10 h-28 bg-linear-to-t from-cocoa to-transparent"
            />
          </>
        ) : (
          <>
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_30%,color-mix(in_oklab,var(--brand-caramel)_35%,transparent),transparent_60%),radial-gradient(ellipse_at_10%_90%,color-mix(in_oklab,var(--brand-burgundy)_45%,transparent),transparent_55%)]"
            />
            <FloatingChocolates className="hidden md:block" />
          </>
        )}
        <div className="mx-auto flex min-h-[30rem] max-w-7xl flex-col justify-center px-4 pb-20 pt-12 sm:min-h-[36rem] sm:pb-24 sm:pt-16 sm:px-6 lg:min-h-[40rem]">
          <div className="stagger max-w-2xl">
            <p
              className="eyebrow flex items-center gap-3 text-gold"
              style={{ "--i": 0 } as React.CSSProperties}
            >
              <span aria-hidden className="h-px w-10 bg-gold" />
              {t.home.heroEyebrow}
            </p>
            <h1
              className="mt-5 text-balance font-display text-5xl font-semibold leading-[1.02] tracking-tight sm:text-7xl lg:text-8xl"
              style={{ "--i": 0 } as React.CSSProperties}
            >
              {title}
            </h1>
            {text ? (
              <p
                className="mt-6 max-w-xl text-lg leading-relaxed text-ivory/85"
                style={{ "--i": 1 } as React.CSSProperties}
              >
                {text}
              </p>
            ) : null}
            <div
              className="mt-10 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              {cta && href ? (
                <Button
                  asChild
                  size="lg"
                  variant="light"
                  className="group max-sm:px-4"
                >
                  <Link href={href}>
                    {cta}
                    <ArrowRight
                      aria-hidden
                      className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
                    />
                  </Link>
                </Button>
              ) : null}
              <Button
                asChild
                size="lg"
                variant="outline-light"
                className="max-sm:px-4"
              >
                <Link href="/custom-orders">{t.inquiry.nav}</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
      <ChocolateDrip className="-mt-px text-cocoa" />
    </section>
  );
}

/** The tagline, drifting by under the hero. */
function TaglineRibbon() {
  const run = Array.from({ length: 6 }, () => t.tagline);
  return (
    <div aria-hidden className="full-bleed -mt-4 overflow-hidden py-6 sm:-mt-6">
      <div className="marquee flex w-max gap-10 whitespace-nowrap font-display text-2xl italic text-caramel sm:text-3xl">
        {[...run, ...run].map((w, i) => (
          <span key={i} className="flex items-center gap-10">
            {w}
            <span className="text-base not-italic text-biscuit">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Promos({ promos }: { promos: PublicBanner[] }) {
  if (!promos.length) return null;
  const h = t.home;
  return (
    <section aria-labelledby="offers" className="reveal mt-14 sm:mt-20">
      <SectionHeading id="offers" eyebrow={h.offersEyebrow} title={h.offers} />
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {promos.map((b) => {
          const body = (
            <>
              {b.imageUrl ? (
                <div className="overflow-hidden rounded-2xl">
                  <ProductImage
                    src={b.imageUrl}
                    alt=""
                    className="aspect-[4/3] transition-transform duration-700 ease-soft group-hover:scale-[1.04]"
                  />
                </div>
              ) : null}
              <div className="p-5">
                <span className="block font-display text-2xl font-semibold leading-tight">
                  {b.title}
                </span>
                {b.text ? (
                  <span className="mt-1.5 block text-cocoa/80">{b.text}</span>
                ) : null}
                {b.cta ? (
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-burgundy">
                    {b.cta}
                    <ArrowRight
                      aria-hidden
                      className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                    />
                  </span>
                ) : null}
              </div>
            </>
          );
          return (
            <li
              key={b.id}
              className="group overflow-hidden rounded-3xl border border-biscuit/50 bg-ivory shadow-soft transition-[box-shadow,transform] duration-500 ease-soft hover:-translate-y-1 hover:shadow-lift"
            >
              {b.href ? (
                <Link href={b.href} className="block">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Categories() {
  // One category at launch: nothing to choose between (site.config.ts).
  if (!siteConfig.catalogue.categories) return null;
  const categories = await getCategoryTree().catch(() => []);
  if (!categories.length) return null;
  return (
    <section aria-labelledby="cats" className="reveal mt-14 sm:mt-20">
      <SectionHeading id="cats" title={t.home.shopByCategory} />
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        {categories.map((c) => (
          <li key={c.slug}>
            <Link href={`/category/${c.slug}`} className="group block">
              <div className="overflow-hidden rounded-2xl">
                <ProductImage
                  src={c.imageUrl}
                  alt={c.name}
                  className="transition-transform duration-700 ease-soft group-hover:scale-[1.04]"
                />
              </div>
              <span className="mt-3 block font-display text-xl font-semibold">
                {c.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const viewAll = (href: string) => (
  <Link
    className="group inline-flex items-center gap-1.5 text-sm font-medium text-burgundy"
    href={href}
  >
    <span className="link-draw">{t.home.viewAll}</span>
    <ArrowRight
      aria-hidden
      className="size-4 transition-transform duration-300 group-hover:translate-x-1"
    />
  </Link>
);

async function Featured() {
  const featured = await getProducts(
    "featured=true&pageSize=8&sort=featured",
  ).catch(() => null);
  if (!featured?.data.length) return null;
  return (
    <section aria-labelledby="fav" className="mt-14 sm:mt-20">
      <SectionHeading
        id="fav"
        eyebrow={t.home.featuredEyebrow}
        title={t.home.featured}
        action={viewAll("/shop")}
        className="reveal"
      />
      <ProductGrid products={featured.data} t={t} morph />
    </section>
  );
}

async function Collections() {
  const collections = await getCollections().catch(() => []);
  if (!collections.length) return null;
  return (
    <section aria-labelledby="cols" className="reveal mt-14 sm:mt-20">
      <SectionHeading
        id="cols"
        eyebrow={t.home.collectionsEyebrow}
        title={t.home.collections}
        action={viewAll("/collections")}
      />
      <CollectionCards collections={collections.slice(0, 6)} carousel />
    </section>
  );
}

/**
 * The homepage in the order staff set (M-45): sections are switched and
 * reordered in the console; the hero and offers come from live banners.
 */
async function Sections() {
  const home = await getHome().catch(() => DEFAULT_HOME);
  const render = (key: HomeSectionKey) => {
    switch (key) {
      case "hero":
        return (
          <>
            <Hero banner={home.hero} />
            <TaglineRibbon />
          </>
        );
      case "promos":
        return <Promos promos={home.promos} />;
      case "categories":
        return <Categories />;
      case "featured":
        return <Featured />;
      case "collections":
        return <Collections />;
      case "posts":
        return home.posts.length ? (
          <section aria-labelledby="posts" className="reveal mt-14 sm:mt-20">
            <SectionHeading
              id="posts"
              eyebrow={t.home.journalEyebrow}
              title={t.blog.latest}
              action={viewAll("/blog")}
            />
            <PostCards posts={home.posts.slice(0, 3)} carousel />
          </section>
        ) : null;
      case "newsletter":
        return <NewsletterSignup />;
    }
  };
  return (
    <>
      {/* Without a hero section the page still needs its one heading. */}
      {home.sections.includes("hero") ? null : (
        <h1 className="sr-only">{t.brand}</h1>
      )}
      {home.sections.map((key) => (
        <Suspense
          key={key}
          fallback={
            key === "featured" ? (
              <div className="mt-14 sm:mt-20">
                <ListSkeleton count={4} />
              </div>
            ) : null
          }
        >
          {render(key)}
        </Suspense>
      ))}
    </>
  );
}

/** Who runs the shop, for search engines (home page only). */
async function OrganizationJsonLd() {
  const store = await getStoreContact();
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: jsonLdScript(organizationJsonLd(store)),
      }}
    />
  );
}

function Content() {
  return (
    <main>
      <Suspense
        fallback={
          <div
            aria-hidden
            className="full-bleed -mt-8 h-[30rem] bg-cocoa sm:h-[36rem] lg:h-[40rem]"
          />
        }
      >
        <RuntimeOnly>
          <Sections />
          <OrganizationJsonLd />
        </RuntimeOnly>
      </Suspense>
    </main>
  );
}

export default function Home() {
  return <Content />;
}
