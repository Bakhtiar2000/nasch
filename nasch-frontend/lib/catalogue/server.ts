import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type {
  CategoryNode,
  CollectionView,
  Facets,
  Page,
  ProductCard,
  ProductDetail,
  PublicQuestion,
  PublicReview,
  ReviewSummary,
} from "./types";
import type { DeliverySummary } from "../seo";

/** Server-to-API base. The browser never sees this; it uses the /backend proxy. */
const API = (process.env.API_ORIGIN ?? "http://localhost:5000") + "/api/v1";

/** `null` for a missing resource — cached functions return it instead of throwing. */
export async function get<T>(
  path: string,
): Promise<{ data: T; meta?: Page<unknown>["meta"] } | null> {
  const res = await fetch(`${API}${path}`, {
    headers: { accept: "application/json" },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return (await res.json()) as { data: T; meta?: Page<unknown>["meta"] };
}

// Public catalogue reads are cached for a short while and tagged so an admin
// save can invalidate them (the admin save path calls revalidateTag, Phase 3+).

export async function getCategoryTree(): Promise<CategoryNode[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (await get<CategoryNode[]>("/categories/tree"))?.data ?? [];
}

export async function getCategory(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (
    (
      await get<
        CategoryNode & {
          breadcrumb: { slug: string; name: string }[];
          children: CategoryNode[];
        }
      >(`/categories/${encodeURIComponent(slug)}`)
    )?.data ?? null
  );
}

export async function getProducts(query: string): Promise<Page<ProductCard>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  const r = await get<ProductCard[]>(`/products${query ? `?${query}` : ""}`);
  return {
    data: r?.data ?? [],
    meta: r?.meta ?? {
      pageNumber: 1,
      pageSize: 24,
      totalPages: 1,
      totalCount: 0,
    },
  };
}

export async function getFacets(query: string): Promise<Facets | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (
    (await get<Facets>(`/products/facets${query ? `?${query}` : ""}`))?.data ??
    null
  );
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (
    (await get<ProductDetail>(`/products/${encodeURIComponent(slug)}`))?.data ??
    null
  );
}

export async function getCollections(): Promise<CollectionView[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (await get<CollectionView[]>("/collections"))?.data ?? [];
}

export async function getCollection(
  slug: string,
): Promise<CollectionView | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (
    (await get<CollectionView>(`/collections/${encodeURIComponent(slug)}`))
      ?.data ?? null
  );
}

export interface SitemapFeed {
  products: { slug: string; updatedAt: string; images: string[] }[];
  categories: { slug: string; updatedAt: string }[];
  collections: { slug: string; updatedAt: string }[];
}

/** Slugs and last change of every public page; language-independent. */
export async function getSitemapFeed(): Promise<SitemapFeed | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");
  return (await get<SitemapFeed>("/catalogue/sitemap"))?.data ?? null;
}

/** The shop's general delivery fee; a shipping-rate change invalidates "settings". */
export async function getDeliverySummary(): Promise<DeliverySummary | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");
  try {
    return (
      (await get<DeliverySummary | null>("/shipping/summary"))?.data ?? null
    );
  } catch {
    return null;
  }
}

/** One live variant in the shopping feed, priced now by the API. */
export interface FeedVariant {
  id: string;
  sku: string;
  label: string;
  price: string;
  compareAtPrice: string | null;
  onSale: boolean;
  saleEndsAt: string | null;
  inStock: boolean;
  weightGrams: number;
}

export interface FeedProduct {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  category: string;
  fulfilmentMode: "STOCKED" | "MADE_TO_ORDER";
  shelfLifeDays: number | null;
  leadTimeHours: number;
  updatedAt: string;
  images: { url: string; variantId: string | null }[];
  variants: FeedVariant[];
}

export interface ProductFeed {
  generatedAt: string;
  products: FeedProduct[];
}

/**
 * Every published product for the shopping feeds. Cached briefly (campaign
 * prices start and end on the minute) and dropped on any catalogue change.
 */
export async function getProductFeed(): Promise<ProductFeed | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogue");
  return (await get<ProductFeed>("/catalogue/feed"))?.data ?? null;
}

/** The first page of approved reviews with the star summary; moderation invalidates "reviews". */
/** Answered questions about a product (D-90), cached with reviews. */
export async function getQuestions(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("reviews");
  const r = await get<PublicQuestion[]>(
    `/products/${encodeURIComponent(slug)}/questions`,
  );
  return r?.data ?? null;
}

/** "Often bought together" (M-72, D-104): changes with orders, not with edits, so hours. */
export async function getBoughtTogether(slug: string): Promise<ProductCard[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");
  const r = await get<ProductCard[]>(
    `/products/${encodeURIComponent(slug)}/together`,
  );
  return r?.data ?? [];
}

export async function getReviews(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("reviews");
  const r = await get<{ reviews: PublicReview[]; summary: ReviewSummary }>(
    `/products/${encodeURIComponent(slug)}/reviews`,
  );
  return r ? { ...r.data, meta: r.meta } : null;
}
