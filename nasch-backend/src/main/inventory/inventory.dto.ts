import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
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
