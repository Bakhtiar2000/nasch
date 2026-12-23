import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  IsIn,
  IsUUID,
  IsOptional,
} from 'class-validator';

export class AdjustStockDto {
  /** The stock the person saw; the change applies only if it still holds. */
  @Type(() => Number) @IsInt() @Min(0) expected: number;
  /** Signed change: negative removes stock. */
  @Type(() => Number) @IsInt() @Min(-100000) @Max(100000) delta: number;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3, { message: 'Say why the stock is changing' })
  @MaxLength(300)
  reason: string;
}

export class InventoryListQueryDto {
  @IsOptional() @IsIn(['true', 'false']) low?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}

export class BatchListQueryDto {
  @IsOptional() @IsUUID() variantId?: string;
  /** Only lots that expire within this many days (or have expired). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  expiringWithinDays?: number;
}

export class WriteOffDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) quantity: number;
  @IsIn(['EXPIRY', 'DAMAGE']) type: 'EXPIRY' | 'DAMAGE';
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3, { message: 'Say what happened' })
  @MaxLength(300)
  reason: string;
}
