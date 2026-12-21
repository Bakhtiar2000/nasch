import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ShippingScope } from 'src/generated/prisma';

export class SaveShippingRateDto {
  @IsEnum(ShippingScope) scope: ShippingScope;
  @IsOptional() @IsUUID() divisionId?: string;
  @IsOptional() @IsUUID() districtId?: string;
  @IsOptional() @IsUUID() thanaId?: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  fee: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  extraPerKg?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  freeOverSubtotal?: number | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
