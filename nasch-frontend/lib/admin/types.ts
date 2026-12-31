import type { ProductBadge } from "@/lib/catalogue/badges";
export type Locale2 = "bn" | "en";
export type ProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export interface AttributeOption {
  id: string;
  value: string;
  label: string;
  labelBn: string | null;
  sortOrder: number;
}
export interface Attribute {
  id: string;
  key: string;
  name: string;
  nameBn: string | null;
  kind: "SELECT" | "NUMBER" | "TEXT" | "BOOLEAN";
  role: "VARIANT_AXIS" | "DESCRIPTIVE";
  isMulti: boolean;
  unit: string | null;
  options: AttributeOption[];
}
export interface ProductType {
  id: string;
  name: string;
  nameBn: string | null;
  isActive: boolean;
  attributes: {
    attributeId: string;
    isRequired: boolean;
    isFilterable: boolean;
    sortOrder: number;
    attribute: Attribute;
  }[];
}
export interface AdminCategory {
  id: string;
  slug: string;
  parentId: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  translations: {
    locale: Locale2;
    name: string;
    description: string | null;
    metaTitle: string | null;
    metaDescription: string | null;
  }[];
  activeProducts: number;
}
export interface AdminCollection {
  id: string;
  slug: string;
  kind: "MANUAL" | "SEASONAL";
  imageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Kept out of search engines (D-84). */
  noindex: boolean;
  live: boolean;
  translations: { locale: Locale2; name: string; description: string | null }[];
  productIds: string[];
}
export interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  status: ProductStatus;
  isFeatured: boolean;
  badges?: ProductBadge[];
  category: string;
  image: string | null;
  variantCount: number;
  priceFrom: string | null;
  stock: number | null;
  lowStock: boolean;
  updatedAt: string;
}
export interface ProductTranslationForm {
  name: string;
  shortDescription: string;
  description: string;
  storageInstructions: string;
  metaTitle: string;
  metaDescription: string;
}
export interface VariantForm {
  id?: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  costPrice: string;
  stockQuantity: string;
  lowStockThreshold: string;
  weightGrams: string;
  isDefault: boolean;
  status: ProductStatus;
  /** attributeId → optionId */
  options: Record<string, string>;
}
export interface ProductForm {
  id?: string;
  slug: string;
  categoryId: string;
  productTypeId: string;
  status: ProductStatus;
  fulfilmentMode: "STOCKED" | "MADE_TO_ORDER";
  leadTimeHours: string;
  shelfLifeDays: string;
  trackBatches: boolean;
  isFeatured: boolean;
  badges: ProductBadge[];
  /** Kept out of search engines (D-84). */
  noindex: boolean;
  /** English only (D-72). */
  translations: { en: ProductTranslationForm };
  variants: VariantForm[];
  images: { url: string; altEn: string; variantSku: string }[];
  /** attributeId → value */
  attributes: Record<
    string,
    {
      optionIds: string[];
      valueNumber: string;
      valueText: string;
      valueBool: boolean | null;
    }
  >;
}
