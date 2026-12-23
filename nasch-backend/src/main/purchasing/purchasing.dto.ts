import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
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

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SupplierDto {
  @trim() @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsOptional() @trim() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @trim() @IsEmail() @MaxLength(120) email?: string;
  @IsOptional() @trim() @IsString() @MaxLength(300) address?: string;
  @IsOptional() @trim() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class SupplierListQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === 'true')
  @IsBoolean()
  activeOnly?: boolean;
}

export class PurchaseLineDto {
  @IsUUID() variantId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) quantity: number;
  /** Price paid per unit, in taka, at most 2 decimals. */
  @trim()
  @Matches(/^\d{1,9}(\.\d{1,2})?$/, { message: 'unitCost must be an amount' })
  unitCost: string;
  @IsOptional() @trim() @IsString() @MaxLength(60) batchNumber?: string;
  @IsOptional() @Matches(DATE) manufacturedOn?: string;
  @IsOptional() @Matches(DATE) expiresOn?: string;
}

export class ReceivePurchaseDto {
  @IsUUID() supplierId: string;
  @IsOptional() @trim() @IsString() @MaxLength(60) invoiceNumber?: string;
  @IsOptional() @trim() @IsString() @MaxLength(1000) notes?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  items: PurchaseLineDto[];
}

export class PurchaseListQueryDto {
  @IsOptional() @IsUUID() supplierId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
