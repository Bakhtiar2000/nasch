import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGrid } from "@/components/catalogue/product-card";
import { ProductImage } from "@/components/catalogue/product-image";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { RuntimeOnly } from "@/components/runtime-only";
import { Button } from "@/components/ui/button";
import {
  getCategoryTree,
  getCollections,
  getProducts,
} from "@/lib/catalogue/server";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

async function Featured({ lang }: { lang: Locale }) {
  const t = getMessages(lang);
  const [featured, categories, collections] = await Promise.all([
    getProducts("featured=true&pageSize=8&sort=featured", lang).catch(
      () => null,
    ),
    getCategoryTree(lang).catch(() => []),
    getCollections(lang).catch(() => []),
  ]);
  return (
    <>
      {categories.length ? (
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
      ) : null}
      {featured?.data.length ? (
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
      ) : null}
      {collections.length ? (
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
      ) : null}
    </>
  );
}

async function Content({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getMessages(lang);
  return (
    <main>
      <section className="rounded-2xl bg-cocoa px-6 py-16 text-center text-ivory sm:py-24">
        <h1 className="font-display text-5xl font-semibold sm:text-6xl">
          {t.home.heroTitle}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-ivory/90">
          {t.home.heroText}
        </p>
        <Button asChild className="mt-8 bg-ivory text-cocoa hover:bg-biscuit">
          <Link href={localePath(lang, "/shop")}>{t.home.heroCta}</Link>
        </Button>
      </section>
      <Suspense
        fallback={
          <div className="mt-14">
            <ListSkeleton />
          </div>
        }
      >
        <RuntimeOnly>
          <Featured lang={lang} />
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
