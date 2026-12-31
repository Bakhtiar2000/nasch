import { OmitType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { StaffOrderDto, StaffOrderLineDto } from 'src/main/order/order.dto';
import { MAX_QUOTE_DISCOUNT, MAX_VALID_DAYS } from './quote-rules';

export class CreateQuoteDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => StaffOrderLineDto)
  lines: StaffOrderLineDto[];

  /** A bulk discount on the whole quote, whole percent. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_QUOTE_DISCOUNT)
  discountPercent?: number;

  /** Days it can be ordered, from today (Dhaka). */
  @IsOptional() @IsInt() @Min(1) @Max(MAX_VALID_DAYS) validDays?: number;

  /** Shown to the customer on the quote: packaging, branding, delivery terms. */
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  )
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** Ordering a quote: the console order body, its items and price coming from the quote. */
export class QuoteOrderDto extends OmitType(StaffOrderDto, [
  'lines',
  'couponCode',
] as const) {}
