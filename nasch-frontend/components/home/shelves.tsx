import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard, ProductGrid } from "@/components/catalogue/product-card";
import { ProductImage } from "@/components/catalogue/product-image";
import { CollectionCards } from "@/components/catalogue/collection-cards";
import { PostCards } from "@/components/content/post-cards";
import { siteConfig } from "@/site.config";
import {
  getCategoryTree,
  getCollection,
  getCollections,
  getProducts,
} from "@/lib/catalogue/server";
import {
  read,
  shelfQuery,
  type Settings,
  type ShelfSource,
} from "@/lib/content/home";
import type { ContentCard, PublicBanner } from "@/lib/content/types";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { GAP, Heading, TextLink } from "./parts";
import { Tiles } from "./story";

/** The products, collections, offers and posts on the homepage (D-81). */

const hid = (id: string) => `home-${id}`;

/** A shelf's standard words, by where its products come from. */
function shelfWords(source: ShelfSource): { eyebrow: string; title: string } {
  const s = t.home.shelf;
  switch (source) {
    case "featured":
      return { eyebrow: t.home.featuredEyebrow, title: t.home.featured };
    case "BEST_SELLER":
      return { eyebrow: t.home.bestsellersEyebrow, title: t.home.bestsellers };
    case "NEW_ARRIVAL":
    case "newest":
      return s.new;
    case "LIMITED_EDITION":
      return s.limited;
    case "GIFT_PICK":
      return s.gifts;
    case "collection":
      return { eyebrow: t.home.collectionsEyebrow, title: t.home.collections };
  }
}

/** One row that scrolls sideways, on every screen. */
function ProductRow({
  products,
}: {
  products: Parameters<typeof ProductCard>[0]["p"][];
}) {
  return (
    <ul className="fade-x -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 [scrollbar-width:none] sm:mx-0 sm:gap-6 sm:px-0 [&>li]:w-[70%] [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-[42%] lg:[&>li]:w-[23%]">
      {products.map((p) => (
        <ProductCard key={p.id} p={p} t={t} />
      ))}
    </ul>
  );
}

export async function ProductShelf({
  id,
  settings,
  morph,
}: {
  id: string;
  settings: Settings;
  /** Photos morph into the product page: one shelf per page only. */
  morph?: boolean;
}) {
  const r = read(settings);
  const q = shelfQuery(r);
  if (!q) return null;
  const [page, collection] = await Promise.all([
    getProducts(q.api).catch(() => null),
    q.source === "collection"
      ? getCollection(r.text("collection") ?? "").catch(() => null)
      : null,
  ]);
  if (!page?.data.length) return null;
  const words = shelfWords(q.source);
  const carousel =
    r.pick("layout", ["grid", "carousel"] as const, "grid") === "carousel";
  return (
    <section aria-labelledby={hid(id)} className={GAP}>
      <Heading
        id={hid(id)}
        eyebrow={r.text("eyebrow") ?? words.eyebrow}
        title={r.text("title") ?? collection?.name ?? words.title}
        action={
          <TextLink href={q.href}>
            {r.text("linkLabel") ?? t.home.viewAll}
          </TextLink>
        }
        className="reveal mb-10"
      />
      {carousel ? (
        <ProductRow products={page.data} />
      ) : (
        <ProductGrid products={page.data} t={t} morph={morph} />
      )}
    </section>
  );
}

export async function CollectionsShelf({
  id,
  settings,
}: {
  id: string;
  settings: Settings;
}) {
  const r = read(settings);
  const collections = await getCollections().catch(() => []);
  if (!collections.length) return null;
  return (
    <section aria-labelledby={hid(id)} className={GAP}>
      <Heading
        id={hid(id)}
        eyebrow={r.text("eyebrow") ?? t.home.collectionsEyebrow}
        title={r.text("title") ?? t.home.collections}
        action={<TextLink href="/collections">{t.home.viewAll}</TextLink>}
        className="reveal mb-10"
      />
      <CollectionCards
        collections={collections.slice(0, r.num("count", 6, 2, 9))}
        carousel={
          r.pick("layout", ["carousel", "grid"] as const, "carousel") ===
          "carousel"
        }
      />
    </section>
  );
}

export async function CategoriesShelf({
  id,
  settings,
}: {
  id: string;
  settings: Settings;
}) {
  // One category at launch: nothing to choose between (site.config.ts).
  if (!siteConfig.catalogue.categories) return null;
  const r = read(settings);
  const categories = await getCategoryTree().catch(() => []);
  if (!categories.length) return null;
  return (
    <section aria-labelledby={hid(id)} className={cn("reveal", GAP)}>
      <Heading
        id={hid(id)}
        eyebrow={r.text("eyebrow")}
        title={r.text("title") ?? t.home.shopByCategory}
        className="mb-10"
      />
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        {categories.map((c) => (
          <li key={c.slug} data-chunk-card>
            <Link href={`/category/${c.slug}`} className="group block">
              <div className="overflow-hidden rounded-2xl">
                <ProductImage
                  src={c.imageUrl}
                  alt={c.name}
                  className="transition-transform duration-700 ease-soft group-hover:scale-[1.04]"
                />
              </div>
              <span className="mt-3 block font-display text-xl">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PromosShelf({
  id,
  settings,
  promos,
}: {
  id: string;
  settings: Settings;
  promos: PublicBanner[];
}) {
  if (!promos.length) return null;
  const r = read(settings);
  const eyebrow = r.text("eyebrow") ?? t.home.offersEyebrow;
  const title = r.text("title") ?? t.home.offers;
  if (r.pick("layout", ["cards", "tiles"] as const, "cards") === "tiles")
    return (
      <Tiles
        id={id}
        eyebrow={eyebrow}
        title={title}
        shape="tall"
        tiles={promos.slice(0, 4).map((b) => ({
          key: b.id,
          image: b.imageUrl,
          eyebrow: null,
          title: b.title,
          text: b.text,
          link: b.cta && b.href ? { label: b.cta, href: b.href } : null,
        }))}
      />
    );
  return (
    <section aria-labelledby={hid(id)} className={cn("reveal", GAP)}>
      <Heading id={hid(id)} eyebrow={eyebrow} title={title} className="mb-10" />
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {promos.slice(0, 6).map((b) => {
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
                <span className="block font-display text-2xl leading-tight">
                  {b.title}
                </span>
                {b.text ? (
                  <span className="mt-1.5 block text-cocoa/80">{b.text}</span>
                ) : null}
                {b.cta ? (
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-burgundy">
                    {b.cta}
                    <ArrowRight
                      aria-hidden
                      className="size-3.5 transition-transform duration-300 group-hover:translate-x-1"
                    />
                  </span>
                ) : null}
              </div>
            </>
          );
          return (
            <li
              key={b.id}
              data-chunk-card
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

export function PostsShelf({
  id,
  settings,
  posts,
}: {
  id: string;
  settings: Settings;
  posts: ContentCard[];
}) {
  if (!posts.length) return null;
  const r = read(settings);
  return (
    <section aria-labelledby={hid(id)} className={cn("reveal", GAP)}>
      <Heading
        id={hid(id)}
        eyebrow={r.text("eyebrow") ?? t.home.journalEyebrow}
        title={r.text("title") ?? t.blog.latest}
        action={<TextLink href="/blog">{t.home.viewAll}</TextLink>}
        className="mb-10"
      />
      <PostCards posts={posts.slice(0, r.num("count", 3, 2, 6))} carousel />
    </section>
  );
}
