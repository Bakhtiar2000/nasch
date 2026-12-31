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

  /** The texted code, on the second submit when `auth.verifyPhoneAtSignUp` is on. */
  @IsOptional()
  @IsString()
  @Length(6, 6)
  phoneCode?: string;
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

  /** In place of `totpCode` when the authenticator is lost: one use each (D-98). */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  recoveryCode?: string;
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

/** Password plus a code from the app (6 digits) or an unused recovery code. */
export class TotpDisableDto {
  @IsString()
  @MinLength(6)
  @MaxLength(40)
  code: string;

  @IsString()
  @MaxLength(100)
  password: string;
}
