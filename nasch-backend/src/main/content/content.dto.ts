import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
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
  BannerPlacement,
  ContentKind,
  MenuPlacement,
} from 'src/generated/prisma';
import { SLUG_PATTERN } from 'src/main/category/category.dto';
import {
  MAX_BLOCKS,
  MAX_MENU_ITEMS,
  MENU_LABEL_MAX,
  PAGE_BANNER_KEYS,
} from './content-rules';
import { HOME_SECTION_KEYS, MAX_HOME_SECTIONS } from './home-sections';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
const lower = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
/** Empty text clears an optional field. */
const blankToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

// Block contents are checked by `cleanBlocks` in the service: their shape
// depends on the type, and images must be in this deployment's media bucket.

export class CreateContentDto {
  @IsEnum(ContentKind) kind: ContentKind;
  @lower() @IsString() @MaxLength(80) @Matches(SLUG_PATTERN) slug: string;
  // English only (D-72); the Bengali fields stay accepted for older clients.
  @IsOptional() @blankToNull() @IsString() @MaxLength(160) titleBn?:
    string | null;
  @trim() @IsString() @MinLength(1) @MaxLength(160) titleEn: string;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) summaryBn?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) summaryEn?:
    string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_BLOCKS) blocksBn?: unknown[];
  @IsArray() @ArrayMaxSize(MAX_BLOCKS) blocksEn: unknown[];
  @IsOptional() @blankToNull() @IsString() @MaxLength(1000) coverUrl?:
    string | null;
  @IsOptional() @IsBoolean() showInFooter?: boolean;
  /** Keep out of search engines (D-84). */
  @IsOptional() @IsBoolean() noindex?: boolean;
}

export class UpdateContentDto {
  @IsOptional()
  @lower()
  @IsString()
  @MaxLength(80)
  @Matches(SLUG_PATTERN)
  slug?: string;
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  titleBn?: string;
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  titleEn?: string;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) summaryBn?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) summaryEn?:
    string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_BLOCKS) blocksBn?: unknown[];
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_BLOCKS) blocksEn?: unknown[];
  @IsOptional() @blankToNull() @IsString() @MaxLength(1000) coverUrl?:
    string | null;
  @IsOptional() @IsBoolean() showInFooter?: boolean;
  /** Keep out of search engines (D-84). */
  @IsOptional() @IsBoolean() noindex?: boolean;
}

export class ContentListQueryDto {
  @IsOptional() @IsEnum(ContentKind) kind?: ContentKind;
}

export class PublishContentDto {
  /** Omit to publish now; a future moment schedules it. */
  @IsOptional() @IsDateString() publishAt?: string;
}

export class PostsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageNumber?: number;
  /** Older storefronts sent a language; it is accepted and ignored (D-72). */
  @IsOptional() @IsString() lang?: string;
}

export class CreateBannerDto {
  @IsEnum(BannerPlacement) placement: BannerPlacement;
  /** PAGE banners: which page. */
  @IsOptional() @blankToNull() @IsIn(PAGE_BANNER_KEYS) pageKey?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(120) titleBn?:
    string | null;
  @trim() @IsString() @MinLength(1) @MaxLength(120) titleEn: string;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) textBn?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) textEn?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(40) ctaBn?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(40) ctaEn?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(500) href?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(1000) imageUrl?:
    string | null;
  @IsOptional() @blankToNull() @IsDateString() startsAt?: string | null;
  @IsOptional() @blankToNull() @IsDateString() endsAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(1000) sortOrder?: number;
}

export class UpdateBannerDto {
  @IsOptional() @IsEnum(BannerPlacement) placement?: BannerPlacement;
  @IsOptional() @blankToNull() @IsIn(PAGE_BANNER_KEYS) pageKey?: string | null;
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titleBn?: string;
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titleEn?: string;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) textBn?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(300) textEn?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(40) ctaBn?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(40) ctaEn?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(500) href?: string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(1000) imageUrl?:
    string | null;
  @IsOptional() @blankToNull() @IsDateString() startsAt?: string | null;
  @IsOptional() @blankToNull() @IsDateString() endsAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(1000) sortOrder?: number;
}

// The homepage (D-81). Settings are checked field by field against the
// section's type by `cleanSettings` in the service, so a problem names the
// field; here only the envelope is checked.
export class CreateHomeSectionDto {
  @IsIn(HOME_SECTION_KEYS, { message: 'Unknown section type' }) type: string;
  @IsOptional() @IsObject() settings?: Record<string, unknown>;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateHomeSectionDto {
  @IsOptional() @IsObject() settings?: Record<string, unknown>;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class HomeSectionOrderDto {
  @IsUUID() id: string;
  @IsBoolean() isActive: boolean;
}

export class HomeSectionsDto {
  @IsArray()
  @ArrayMaxSize(MAX_HOME_SECTIONS)
  @ValidateNested({ each: true })
  @Type(() => HomeSectionOrderDto)
  sections: HomeSectionOrderDto[];
}

export class MenuParamDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(MenuPlacement, { message: 'Menu must be header or footer' })
  menu: MenuPlacement;
}

// Lengths and links are checked (and cleaned) by `cleanMenu` in the service,
// so a problem names the row; these bounds only keep the body small.
export class MenuItemDto {
  @IsOptional() @IsString() @MaxLength(MENU_LABEL_MAX * 2) labelBn?: string;
  @IsString() @MaxLength(MENU_LABEL_MAX * 2) labelEn: string;
  @IsString() @MaxLength(600) href: string;
}

export class SaveMenuDto {
  @IsArray()
  @ArrayMaxSize(MAX_MENU_ITEMS * 2)
  @ValidateNested({ each: true })
  @Type(() => MenuItemDto)
  items: MenuItemDto[];
}

export class CreateRedirectDto {
  @trim() @IsString() @MinLength(2) @MaxLength(300) fromPath: string;
  @trim() @IsString() @MinLength(1) @MaxLength(500) toPath: string;
  @IsOptional() @IsBoolean() permanent?: boolean;
}

export class RedirectLookupDto {
  @IsString() @MinLength(1) @MaxLength(600) path: string;
  @IsOptional() @IsString() lang?: string;
}
