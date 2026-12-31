import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CollectionKind, Locale } from 'src/generated/prisma';
import { SLUG_PATTERN } from 'src/main/category/category.dto';

export class CollectionTranslationDto {
  @IsEnum(Locale) locale: Locale;
  @IsString() @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class SaveCollectionDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(SLUG_PATTERN)
  slug?: string;
  @IsEnum(CollectionKind) kind: CollectionKind;
  @IsOptional() @IsString() @MaxLength(500) imageUrl?: string | null;
  @IsOptional() @IsDateString() startsAt?: string | null;
  @IsOptional() @IsDateString() endsAt?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  /** Keep out of search engines (D-84); the page still opens by address. */
  @IsOptional() @IsBoolean() noindex?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => CollectionTranslationDto)
  translations: CollectionTranslationDto[];

  /** In display order. */
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  productIds: string[];
}
