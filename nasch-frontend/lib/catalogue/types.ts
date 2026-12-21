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
  fulfilmentMode: "STOCKED" | "MADE_TO_ORDER";
}

export interface ProductVariantView {
  id: string;
  sku: string;
  price: string;
  compareAtPrice: string | null;
  onSale: boolean;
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
  productCount?: number;
}
