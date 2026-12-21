import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { MAX_LINE_QUANTITY } from './cart-rules';

export class AddCartItemDto {
  @IsUUID() variantId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_LINE_QUANTITY) quantity: number;
}

export class SetCartItemDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_LINE_QUANTITY) quantity: number;
}
