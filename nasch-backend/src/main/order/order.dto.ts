import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { BdPhone } from 'src/common/bd-phone';
import { OrderStatus, PaymentMethod } from 'src/generated/prisma';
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
  @IsOptional() @trim() @IsString() @MaxLength(32) couponCode?: string;
  @IsOptional() @trim() @IsString() @MaxLength(500) notes?: string;
}

export class TrackQueryDto {
  @trim() @IsString() @MaxLength(32) number: string;
  @BdPhone() phone: string;
}

export class OrderListQueryDto {
  @IsOptional() @IsEnum(OrderStatus) status?: OrderStatus;
  @IsOptional() @trim() @IsString() @MaxLength(60) searchTerm?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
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
