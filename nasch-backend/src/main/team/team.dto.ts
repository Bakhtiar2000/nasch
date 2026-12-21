import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BdPhone } from 'src/common/bd-phone';

const trim = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  );

export class InviteMemberDto {
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  fullName: string;

  @trim()
  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toLowerCase().trim() : (value as unknown),
  )
  email: string;

  @IsUUID('4')
  roleId: string;
}

export class AcceptInviteDto {
  @IsString()
  @Length(32, 200)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  password: string;

  @IsOptional()
  @BdPhone()
  phone?: string;
}

export class UpdateMemberDto {
  @IsOptional()
  @IsUUID('4')
  roleId?: string;

  @IsOptional()
  @IsEnum({ ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' })
  status?: 'ACTIVE' | 'INACTIVE';
}

export class RoleDto {
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  permissions: string[];
}
