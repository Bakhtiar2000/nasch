import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductGrid } from "@/components/catalogue/product-card";
import { ProductImage } from "@/components/catalogue/product-image";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { PostCards } from "@/components/content/post-cards";
import { NewsletterSignup } from "@/components/newsletter";
import { RuntimeOnly } from "@/components/runtime-only";
import { Button } from "@/components/ui/button";
import {
  getCategoryTree,
  getCollections,
  getProducts,
} from "@/lib/catalogue/server";
import { DEFAULT_HOME, getHome } from "@/lib/content/server";
import type { HomeSectionKey, PublicBanner } from "@/lib/content/types";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { getStoreContact } from "@/lib/settings/server";
import { jsonLdScript, localeAlternates, organizationJsonLd } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { alternates: localeAlternates("/", lang) };
}

/** A banner's link: a site path in the visitor's language, or an https address. */
const bannerHref = (lang: Locale, href: string) =>
  href.startsWith("/") ? localePath(lang, href) : href;

function Hero({ lang, banner }: { lang: Locale; banner: PublicBanner | null }) {
  const t = getMessages(lang).home;
  const title = banner?.title ?? t.heroTitle;
  const text = banner ? banner.text : t.heroText;
  const cta = banner ? banner.cta : t.heroCta;
  const href = banner ? banner.href : "/shop";
  return (
    <section className="relative overflow-hidden rounded-2xl bg-cocoa px-6 py-16 text-center text-ivory sm:py-24">
      {banner?.imageUrl ? (
        <ProductImage
          src={banner.imageUrl}
          alt=""
          load="lcp"
          sizes="100vw"
          className="absolute inset-0 aspect-auto h-full w-full opacity-40"
        />
      ) : null}
      <div className="relative">
        <h1 className="font-display text-5xl font-semibold sm:text-6xl">
          {title}
        </h1>
        {text ? (
          <p className="mx-auto mt-4 max-w-xl text-lg text-ivory/90">{text}</p>
        ) : null}
        {cta && href ? (
          <Button asChild className="mt-8 bg-ivory text-cocoa hover:bg-biscuit">
            <Link href={bannerHref(lang, href)}>{cta}</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function Promos({ lang, promos }: { lang: Locale; promos: PublicBanner[] }) {
  if (!promos.length) return null;
  return (
    <section aria-label={getMessages(lang).home.offers} className="mt-14">
      <ul className="grid gap-4 sm:grid-cols-3">
        {promos.map((b) => {
          const body = (
            <>
              {b.imageUrl ? (
                <ProductImage
                  src={b.imageUrl}
                  alt=""
                  className="aspect-[3/2] rounded-lg"
                />
              ) : null}
              <span className="mt-3 block font-display text-2xl font-semibold">
                {b.title}
              </span>
              {b.text ? (
                <span className="mt-1 block text-cocoa/80">{b.text}</span>
              ) : null}
              {b.cta ? (
                <span className="mt-2 block font-medium text-burgundy">
                  {b.cta}
                </span>
              ) : null}
            </>
          );
          return (
            <li
              key={b.id}
              className="rounded-xl border border-biscuit bg-ivory p-4"
            >
              {b.href ? (
                <Link href={bannerHref(lang, b.href)} className="group block">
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

async function Categories({ lang }: { lang: Locale }) {
  const t = getMessages(lang);
  const categories = await getCategoryTree(lang).catch(() => []);
  if (!categories.length) return null;
  return (
    <section aria-labelledby="cats" className="mt-14">
      <h2 id="cats" className="mb-6 font-display text-3xl font-semibold">
        {t.home.shopByCategory}
      </h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {categories.map((c) => (
          <li key={c.slug}>
            <Link
              href={localePath(lang, `/category/${c.slug}`)}
              className="group block"
            >
              <ProductImage
                src={c.imageUrl}
                alt={c.name}
                className="rounded-lg"
              />
              <span className="mt-2 block font-medium group-hover:underline">
                {c.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Featured({ lang }: { lang: Locale }) {
  const t = getMessages(lang);
  const featured = await getProducts(
    "featured=true&pageSize=8&sort=featured",
    lang,
  ).catch(() => null);
  if (!featured?.data.length) return null;
  return (
    <section aria-labelledby="fav" className="mt-14">
      <div className="mb-6 flex items-end justify-between">
        <h2 id="fav" className="font-display text-3xl font-semibold">
          {t.home.featured}
        </h2>
        <Link
          className="text-sm text-burgundy hover:underline"
          href={localePath(lang, "/shop")}
        >
          {t.home.viewAll}
        </Link>
      </div>
      <ProductGrid products={featured.data} locale={lang} t={t} />
    </section>
  );
}

async function Collections({ lang }: { lang: Locale }) {
  const t = getMessages(lang);
  const collections = await getCollections(lang).catch(() => []);
  if (!collections.length) return null;
  return (
    <section aria-labelledby="cols" className="mt-14">
      <h2 id="cols" className="mb-6 font-display text-3xl font-semibold">
        {t.home.collections}
      </h2>
      <ul className="flex flex-wrap gap-3">
        {collections.map((c) => (
          <li key={c.slug}>
            <Link
              className="inline-block rounded-full border border-biscuit px-5 py-2 hover:bg-biscuit/30"
              href={localePath(lang, `/collection/${c.slug}`)}
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The homepage in the order staff set (M-45): sections are switched and
 * reordered in the console; the hero and offers come from live banners.
 */
async function Sections({ lang }: { lang: Locale }) {
  const t = getMessages(lang);
  const home = await getHome(lang).catch(() => DEFAULT_HOME);
  const render = (key: HomeSectionKey) => {
    switch (key) {
      case "hero":
        return <Hero lang={lang} banner={home.hero} />;
      case "promos":
        return <Promos lang={lang} promos={home.promos} />;
      case "categories":
        return <Categories lang={lang} />;
      case "featured":
        return <Featured lang={lang} />;
      case "collections":
        return <Collections lang={lang} />;
      case "posts":
        return home.posts.length ? (
          <section aria-labelledby="posts" className="mt-14">
            <div className="mb-6 flex items-end justify-between">
              <h2 id="posts" className="font-display text-3xl font-semibold">
                {t.blog.latest}
              </h2>
              <Link
                className="text-sm text-burgundy hover:underline"
                href={localePath(lang, "/blog")}
              >
                {t.home.viewAll}
              </Link>
            </div>
            <PostCards posts={home.posts} locale={lang} />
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
              <div className="mt-14">
                <ListSkeleton />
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

async function Content({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <Suspense
        fallback={
          <div
            aria-hidden
            className="h-80 animate-pulse rounded-2xl bg-cocoa/10"
          />
        }
      >
        <RuntimeOnly>
          <Sections lang={lang} />
          <OrganizationJsonLd />
        </RuntimeOnly>
      </Suspense>
    </main>
  );
}

export default function Home(props: PageProps<"/[lang]">) {
  return (
    <Suspense fallback={null}>
      <Content {...props} />
    </Suspense>
  );
}
