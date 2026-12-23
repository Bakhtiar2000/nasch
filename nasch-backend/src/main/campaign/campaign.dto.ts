import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CampaignDiscountType } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class CreateCampaignDto {
  @trim() @IsString() @MinLength(1) @MaxLength(80) name: string;
  @IsUUID() collectionId: string;
  @IsEnum(CampaignDiscountType) discountType: CampaignDiscountType;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  discountValue: number;
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateCampaignDto {
  @IsOptional() @trim() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @IsOptional() @IsUUID() collectionId?: string;
  @IsOptional()
  @IsEnum(CampaignDiscountType)
  discountType?: CampaignDiscountType;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  discountValue?: number;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
