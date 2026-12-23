import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
import { RefundMethod, ReturnReason, ReturnStatus } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class ReturnLineDto {
  @IsUUID() orderItemId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000) quantity: number;
}

export class OpenReturnDto {
  @IsEnum(ReturnReason) reason: ReturnReason;
  @IsOptional() @trim() @IsString() @MaxLength(500) note?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  items: ReturnLineDto[];
}

export class ApproveReturnDto {
  @IsOptional() @trim() @IsString() @MaxLength(300) note?: string;
  /** Refund the delivery fee too (only when the shop was at fault). */
  @IsOptional() @IsBoolean() refundDelivery?: boolean;
}

export class RejectReturnDto {
  @trim()
  @IsString()
  @MinLength(3, { message: 'Say why' })
  @MaxLength(300)
  note: string;
}

export class ReceiveLineDto {
  @IsUUID() returnItemId: string;
  @IsBoolean() restock: boolean;
}
export class ReceiveReturnDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  items: ReceiveLineDto[];
}

export class CompleteReturnDto {
  @IsOptional() @IsEnum(RefundMethod) method?: RefundMethod;
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  reference?: string;
}

export class ReturnListQueryDto {
  @IsOptional() @IsEnum(ReturnStatus) status?: ReturnStatus;
}
