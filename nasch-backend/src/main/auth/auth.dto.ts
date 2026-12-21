import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BdPhone } from 'src/common/bd-phone';
import { Locale, OtpPurpose } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  );

export class RegisterDto {
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  fullName: string;

  @BdPhone()
  phone: string;

  /** Optional: a phone is enough to shop. */
  @IsOptional()
  @trim()
  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toLowerCase() : (value as unknown),
  )
  email?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  password: string;

  @IsOptional()
  @IsEnum(Locale)
  locale?: Locale;
}

export class LoginDto {
  /** Phone or email. */
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  identifier: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  password: string;

  /** Staff with two-factor on. */
  @IsOptional()
  @IsString()
  @Length(6, 6)
  totpCode?: string;
}

export class RequestOtpDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  identifier: string;

  @IsEnum(OtpPurpose)
  purpose: OtpPurpose;
}

export class VerifyOtpDto extends RequestOtpDto {
  @IsString()
  @Length(6, 6)
  code: string;
}

export class ForgotPasswordDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  identifier: string;
}

export class ResetPasswordDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  identifier: string;

  @IsString()
  @Length(6, 6)
  code: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  newPassword: string;
}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(100)
  password: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  newPassword: string;
}

export class TotpCodeDto {
  @IsString()
  @Length(6, 6)
  code: string;
}

export class TotpDisableDto extends TotpCodeDto {
  @IsString()
  @MaxLength(100)
  password: string;
}
