import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SubscriberStatus } from 'src/generated/prisma';

const lower = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

export class SubscribeDto {
  @lower() @IsEmail() @MaxLength(254) email: string;
  /** Honeypot. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

export class ConfirmDto {
  @IsString() @MinLength(20) @MaxLength(100) token: string;
}

export class UnsubscribeDto {
  @lower() @IsEmail() @MaxLength(254) email: string;
  @IsString() @MinLength(10) @MaxLength(60) token: string;
}

export class MarketingPreferencesDto {
  @IsOptional() @IsBoolean() email?: boolean;
  @IsOptional() @IsBoolean() sms?: boolean;
}

export class SubscriberQueryDto {
  @IsOptional() @IsEnum(SubscriberStatus) status?: SubscriberStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
}
