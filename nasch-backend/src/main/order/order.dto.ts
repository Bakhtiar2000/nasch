import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { BdPhone } from 'src/common/bd-phone';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from 'src/generated/prisma';
import { AMOUNT, QUEUE_NAME_MAX } from './order-queue';
import { AttributionDto } from 'src/main/analytics/analytics.dto';
import { CreateAddressDto } from 'src/main/user/user.dto';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class QuoteDto {
  @IsUUID('4') thanaId: string;
  @IsOptional() @trim() @IsString() @MaxLength(32) couponCode?: string;
}

export class CheckoutDto {
  @trim() @IsString() @MinLength(2) @MaxLength(80) customerName: string;
  @BdPhone() customerPhone: string;
  @IsOptional() @trim() @IsEmail() @MaxLength(120) customerEmail?: string;

  /** A saved address of the signed-in customer… */
  @IsOptional() @IsUUID('4') addressId?: string;
  /** …or a new one. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateAddressDto)
  address?: CreateAddressDto;

  @IsEnum(PaymentMethod) paymentMethod: PaymentMethod;
  /** Dhaka calendar day; required when the basket has made-to-order items. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use a date like 2026-12-25' })
  deliveryDate?: string;
  @IsOptional() @trim() @IsString() @MaxLength(32) couponCode?: string;
  @IsOptional() @trim() @IsString() @MaxLength(500) notes?: string;
  /** M-42: the browser's ids and first/last touch; the server normalises. */
  @IsOptional()
  @ValidateNested()
  @Type(() => AttributionDto)
  attribution?: AttributionDto;
}

/** By number plus the phone, or number plus the token from the signed link. */
export class TrackQueryDto {
  @trim() @IsString() @MaxLength(32) number: string;
  @ValidateIf((o: TrackQueryDto) => !o.t) @BdPhone() phone?: string;
  @ValidateIf((o: TrackQueryDto) => !o.phone)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{22}$/, { message: 'Invalid tracking link' })
  t?: string;
}

const amountText = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'number' ? String(value) : value,
  );
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * What the order list can filter by (PRD R5), and what a saved queue stores
 * (D-59). Ranges are checked together by `filterProblem`.
 */
export class OrderFilterDto {
  @IsOptional() @IsEnum(OrderStatus) status?: OrderStatus;
  /** Only orders on hold. */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  held?: boolean;
  @IsOptional() @trim() @IsString() @MaxLength(60) searchTerm?: string;
  @IsOptional() @IsEnum(PaymentStatus) paymentStatus?: PaymentStatus;
  @IsOptional() @IsEnum(PaymentMethod) paymentMethod?: PaymentMethod;
  /** Where it goes: the district of the delivery thana. */
  @IsOptional() @IsUUID() districtId?: string;
  /** Placed on or after this Dhaka day. */
  @IsOptional()
  @Matches(DAY, { message: 'from must be a YYYY-MM-DD day' })
  from?: string;
  /** Placed on or before this Dhaka day. */
  @IsOptional()
  @Matches(DAY, { message: 'to must be a YYYY-MM-DD day' })
  to?: string;
  @IsOptional()
  @amountText()
  @Matches(AMOUNT, { message: 'The lowest total is an amount in taka' })
  minTotal?: string;
  @IsOptional()
  @amountText()
  @Matches(AMOUNT, { message: 'The highest total is an amount in taka' })
  maxTotal?: string;
}

export class OrderListQueryDto extends OrderFilterDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class SaveQueueDto {
  @trim()
  @IsString()
  @MinLength(2, { message: 'Name the queue' })
  @MaxLength(QUEUE_NAME_MAX)
  name: string;
  @ValidateNested()
  @Type(() => OrderFilterDto)
  filters: OrderFilterDto;
}

export class ChangeStatusDto {
  @IsEnum(OrderStatus) status: OrderStatus;
  @IsOptional() @trim() @IsString() @MaxLength(300) note?: string;
}

export class RecordCashDto {
  /** Cash sheet / courier settlement / receipt number someone can look up. */
  @trim()
  @IsString()
  @MinLength(3, { message: 'Enter the receipt or settlement reference' })
  @MaxLength(80)
  reference: string;
}

export class CancelOrderDto {
  @IsOptional() @trim() @IsString() @MaxLength(300) reason?: string;
}

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,64}$/;
export const ONLINE_METHODS_NOT_YET = ['SSLCOMMERZ', 'BKASH', 'NAGAD'] as const;

export class HoldOrderDto {
  /** Staff-only: why it waits (address check, suspected fake, customer reply). */
  @trim()
  @IsString()
  @MinLength(3, { message: 'Say why the order is on hold' })
  @MaxLength(300)
  reason: string;
}

export class ReleaseHoldDto {
  @IsOptional() @trim() @IsString() @MaxLength(300) note?: string;
}

export class OrderNoteDto {
  @trim()
  @IsString()
  @MinLength(2, { message: 'Write the note' })
  @MaxLength(1000)
  note: string;
}

export class BulkStatusDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[];
  @IsEnum(OrderStatus) status: OrderStatus;
  @IsOptional() @trim() @IsString() @MaxLength(300) note?: string;
}

/** Orders placed on these Dhaka days (inclusive), at most 93 days. */
export class OrderExportQueryDto {
  @IsOptional() @IsEnum(OrderStatus) status?: OrderStatus;
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be YYYY-MM-DD' })
  from: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be YYYY-MM-DD' })
  to: string;
}
