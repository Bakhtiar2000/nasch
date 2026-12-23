import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
} from 'class-validator';
import { CapacityScope } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SaveCapacityRuleDto {
  @trim() @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsEnum(CapacityScope) scope: CapacityScope;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsUUID() productTypeId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) dailyMax: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class BlackoutDto {
  @Matches(ISO_DATE, { message: 'Use a date like 2026-12-25' }) date: string;
  @trim() @IsString() @MinLength(2) @MaxLength(120) reason: string;
}

export class UsageQueryDto {
  @Matches(ISO_DATE) from: string;
  @Matches(ISO_DATE) to: string;
}
