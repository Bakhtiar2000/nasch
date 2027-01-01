import { OmitType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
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
import { ORDER_SORTS, type OrderSort } from './order-sort';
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

/** Plain text for a printed card: no control characters, one line break at most in a row. */
const cardText = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .replace(/\r\n?/g, '\n')
          // eslint-disable-next-line no-control-regex
          .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim() || undefined
      : value,
  );

/** M-67 (D-99): the order is a gift; the address is the recipient's. */
export class GiftDto {
  @IsOptional() @cardText() @IsString() @MaxLength(300) message?: string;
  /** The name on the card; the customer's name when left out. */
  @IsOptional() @trim() @IsString() @MaxLength(60) from?: string;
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
  @IsOptional() @ValidateNested() @Type(() => GiftDto) gift?: GiftDto;
  /** M-64 (D-96): the code texted to `customerPhone` when the order asked for one. */
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' })
  phoneCode?: string;
  /** M-42: the browser's ids and first/last touch; the server normalises. */
  @IsOptional()
  @ValidateNested()
  @Type(() => AttributionDto)
  attribution?: AttributionDto;
}

/** Where a console-entered order came from (M-66, D-97); kept as its source. */
export const ORDER_CHANNELS = [
  'PHONE',
  'MESSENGER',
  'WHATSAPP',
  'INSTAGRAM',
  'WALK_IN',
  'OTHER',
] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export class StaffOrderLineDto {
  @IsUUID('4') variantId: string;
  @IsInt() @Min(1) @Max(999) quantity: number;
}

/**
 * An order staff take by phone or chat (M-66, D-97): the checkout body with
 * the items listed instead of a basket, a new address only, and its channel.
 */
export class StaffOrderDto extends OmitType(CheckoutDto, [
  'addressId',
  'attribution',
  'phoneCode',
] as const) {
  @IsIn(ORDER_CHANNELS) channel: OrderChannel;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => StaffOrderLineDto)
  lines: StaffOrderLineDto[];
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
  /** At least this risk level (D-91): MEDIUM is a score of 20+, HIGH 50+. */
  @IsOptional() @IsIn(['MEDIUM', 'HIGH']) risk?: 'MEDIUM' | 'HIGH';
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
  /** Not part of a saved queue's filters: how the list is ordered. */
  @IsOptional() @IsIn(ORDER_SORTS) sort?: OrderSort;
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
