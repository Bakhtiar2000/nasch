import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BdPhone } from 'src/common/bd-phone';
import { PostalCode } from 'src/common/postcode';
import { Locale } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  );

export class UpdateProfileDto {
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  fullName?: string;

  @IsOptional()
  @IsEnum(Locale)
  locale?: Locale;
}

export class CreateAddressDto {
  @IsOptional()
  @IsIn(['Home', 'Office', 'Other'])
  label?: string;

  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  recipientName: string;

  @BdPhone()
  phone: string;

  @IsUUID('4')
  thanaId: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(80)
  area?: string;

  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  line1: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(120)
  landmark?: string;

  @PostalCode()
  postalCode?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateAddressDto extends CreateAddressDto {}
