import type { ProductBadge } from "./badges";

export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  shortDescription: string | null;
  category: { slug: string; name: string };
  image: string | null;
  price: string | null;
  priceFrom: boolean;
  compareAtPrice: string | null;
  onSale: boolean;
  inStock: boolean;
  isFeatured: boolean;
  badges: ProductBadge[];
  fulfilmentMode: "STOCKED" | "MADE_TO_ORDER";
}

export interface ProductVariantView {
  id: string;
  sku: string;
  price: string;
  compareAtPrice: string | null;
  onSale: boolean;
  /** Set when a campaign priced it: when the price goes back. */
  saleEndsAt: string | null;
  inStock: boolean;
  lowStock: boolean;
  weightGrams: number;
  isDefault: boolean;
  options: {
    attribute: { key: string; name: string };
    value: string;
    label: string;
  }[];
}

export interface ProductDetail extends ProductCard {
  description: string | null;
  storageInstructions: string | null;
  shelfLifeDays: number | null;
  leadTimeHours: number;
  metaTitle: string | null;
  metaDescription: string | null;
  /** Kept out of search engines by staff (D-84). */
  noindex?: boolean;
  defaultVariantId: string;
  variants: ProductVariantView[];
  images: { url: string; alt: string; variantId: string | null }[];
  attributes: {
    key: string;
    name: string;
    unit: string | null;
    kind: string;
    values: string[];
  }[];
  breadcrumb: { slug: string; name: string }[];
  /** Approved reviews only; `average` is a 2-decimal string, null with none. */
  rating: { average: string | null; count: number };
}

export interface ReviewSummary {
  average: string | null;
  count: number;
  distribution: Record<string, number>;
}

/** A published review as anyone sees it: first name and initial only. */
/** An answered product question (D-90); askedBy is null for the shop's own entries. */
export interface PublicQuestion {
  id: string;
  question: string;
  answer: string;
  askedBy: string | null;
  answeredAt: string;
}

export interface PublicReview {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  locale: string;
  author: string;
  verified: boolean;
  createdAt: string;
}

/** The signed-in customer's own review, whatever its state. */
export interface MyReview {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  decisionNote: string | null;
  verified: boolean;
  createdAt: string;
}

export interface CategoryNode {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  children?: CategoryNode[];
}

export interface Facets {
  total: number;
  price: { min: string | null; max: string | null } | null;
  attributes: {
    key: string;
    name: string;
    /** "exclude": a "free from" filter (allergens, D-102); counts are what is left. */
    mode?: "include" | "exclude";
    options: { value: string; label: string; count: number }[];
  }[];
}

export interface Page<T> {
  data: T[];
  meta: {
    pageNumber: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
  };
}

export interface CollectionView {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** Kept out of search engines by staff (D-84). */
  noindex?: boolean;
  productCount?: number;
  /** The campaign running on it (detail view only). */
  campaign?: {
    discountType: "PERCENT" | "FIXED";
    discountValue: string;
    endsAt: string;
  } | null;
}
