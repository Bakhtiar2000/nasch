import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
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
import { AttributeKind, AttributeRole } from 'src/generated/prisma';

export class CreateAttributeDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,40}$/, {
    message:
      'Key is lowercase letters, digits and underscores, e.g. cocoa_percent',
  })
  key: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameBn?: string;

  @IsEnum(AttributeKind)
  kind: AttributeKind;

  @IsEnum(AttributeRole)
  role: AttributeRole;

  @IsOptional()
  @IsBoolean()
  isMulti?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string;
}

export class UpdateAttributeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameBn?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string | null;
}

export class OptionDto {
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9_.-]{0,40}$/i, {
    message: 'Value is a short code, e.g. 80g or dark',
  })
  value: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  label: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  labelBn?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

export class TypeAttributeDto {
  @IsUUID()
  attributeId: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  isFilterable?: boolean;
}

export class SaveProductTypeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nameBn?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** The full list, in display order. */
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TypeAttributeDto)
  attributes: TypeAttributeDto[];
}
