import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  FulfilmentMode,
  Locale,
  ProductBadge,
  ProductStatus,
} from 'src/generated/prisma';
import { SLUG_PATTERN } from 'src/main/category/category.dto';
import { MAX_IMAGES, MAX_VARIANTS } from './product-rules';
import { BULK_MAX } from 'src/utils/bulk';

const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const trim = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  );

export class ProductTranslationDto {
  @IsEnum(Locale) locale: Locale;
  @IsString() @MaxLength(160) @trim() name: string;
  @IsOptional() @IsString() @MaxLength(400) shortDescription?: string;
  @IsOptional() @IsString() @MaxLength(8000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) storageInstructions?: string;
  @IsOptional() @IsString() @MaxLength(160) metaTitle?: string;
  @IsOptional() @IsString() @MaxLength(320) metaDescription?: string;
}

export class VariantOptionDto {
  @IsUUID() attributeId: string;
  @IsUUID() optionId: string;
}

export class VariantDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @MinLength(1) @MaxLength(60) @trim() sku: string;
  @Matches(MONEY, { message: 'Price must be a number with at most 2 decimals' })
  price: string;
  @IsOptional()
  @Matches(MONEY, { message: 'Compare-at price must be a number' })
  compareAtPrice?: string | null;
  @IsOptional()
  @Matches(MONEY, { message: 'Cost price must be a number' })
  costPrice?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) stockQuantity?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(100_000) lowStockThreshold?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) weightGrams?: number;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsEnum(ProductStatus) status: ProductStatus;
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => VariantOptionDto)
  options: VariantOptionDto[];
}

export class ProductImageDto {
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/|\/)/, {
    message: 'Image must be an uploaded file URL',
  })
  url: string;
  @IsOptional() @IsString() @MaxLength(160) altEn?: string;
  @IsOptional() @IsString() @MaxLength(160) altBn?: string;
  /** SKU of the variant this image belongs to; omit for the whole product. */
  @IsOptional() @IsString() @MaxLength(60) variantSku?: string | null;
}

export class ProductValueDto {
  @IsUUID() attributeId: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsUUID(undefined, { each: true })
  optionIds?: string[];
  @IsOptional() @Matches(/^-?\d{1,9}(\.\d{1,3})?$/) valueNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(300) valueText?: string | null;
  @IsOptional() @IsBoolean() valueBool?: boolean | null;
}

export class SaveProductDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(SLUG_PATTERN, {
    message: 'Slug may contain letters, digits and single hyphens',
  })
  slug?: string;
  @IsUUID() categoryId: string;
  @IsUUID() productTypeId: string;
  @IsEnum(ProductStatus) status: ProductStatus;
  @IsEnum(FulfilmentMode) fulfilmentMode: FulfilmentMode;
  @IsOptional() @IsInt() @Min(0) @Max(24 * 60) leadTimeHours?: number;
  @IsOptional() @IsInt() @Min(1) @Max(3650) shelfLifeDays?: number | null;
  @IsOptional() @IsBoolean() isFeatured?: boolean;
  /** Keep out of search engines (D-84); the page still opens by address. */
  @IsOptional() @IsBoolean() noindex?: boolean;
  /** Merchandising labels (D-73); each at most once. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsEnum(ProductBadge, { each: true })
  badges?: ProductBadge[];
  /** Receive and sell this product by lot (FEFO, expiry). Stocked products only. */
  @IsOptional() @IsBoolean() trackBatches?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => ProductTranslationDto)
  translations: ProductTranslationDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_VARIANTS)
  @ValidateNested({ each: true })
  @Type(() => VariantDto)
  variants: VariantDto[];

  @IsArray()
  @ArrayMaxSize(MAX_IMAGES + 1)
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images: ProductImageDto[];

  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ProductValueDto)
  attributes: ProductValueDto[];
}

/** How the console's product list can be sorted; newest first by default. */
export const ADMIN_PRODUCT_SORTS = [
  'newest',
  'oldest',
  'updated',
  'name',
] as const;
export type AdminProductSort = (typeof ADMIN_PRODUCT_SORTS)[number];

export class AdminProductQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number = 1;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;
  @IsOptional() @IsString() @MaxLength(80) searchTerm?: string;
  @IsOptional() @IsEnum(ProductStatus) status?: ProductStatus;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsIn(ADMIN_PRODUCT_SORTS) sortBy?: AdminProductSort;
}

export class PublicProductQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number = 1;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  pageSize?: number = 24;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsString() @MaxLength(120) category?: string;
  @IsOptional() @IsString() @MaxLength(120) collection?: string;
  @IsOptional() @Type(() => Number) @Min(0) priceMin?: number;
  @IsOptional() @Type(() => Number) @Min(0) priceMax?: number;
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  inStock?: boolean;
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  featured?: boolean;
  @IsOptional() @IsEnum(ProductBadge) badge?: ProductBadge;
  @IsOptional() @IsString() sort?:
    'newest' | 'featured' | 'price_asc' | 'price_desc' | 'name';
  @IsOptional() @IsString() lang?: string;
}

export class RecentProductsQueryDto {
  @IsString() @MaxLength(1600) slugs: string;
  @IsOptional() @IsString() lang?: string;
}

/** Publish, unpublish or archive several products at once. */
export class BulkProductStatusDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BULK_MAX)
  @IsUUID('all', { each: true })
  ids: string[];
  @IsEnum(ProductStatus) status: ProductStatus;
}
