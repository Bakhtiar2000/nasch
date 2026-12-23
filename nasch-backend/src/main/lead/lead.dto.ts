import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { BdPhone } from 'src/common/bd-phone';
import { LeadSource, LeadStatus, LeadTopic } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
const lower = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
const bool = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );

/** What anyone may tell us from the website. Plain text only. */
export class CreateInquiryDto {
  @IsEnum(LeadTopic) topic: LeadTopic;
  @trim() @IsString() @MinLength(2) @MaxLength(120) name: string;
  @BdPhone() phone: string;
  @IsOptional() @lower() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @trim() @IsString() @MaxLength(160) company?: string;
  @trim()
  @IsString()
  @MinLength(10, { message: 'Tell us a little more (at least 10 characters)' })
  @MaxLength(2000)
  message: string;
  /** The day it is for (YYYY-MM-DD), when there is one. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use a date like 2027-02-14' })
  eventDate?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  quantity?: number;
  /** Taka, up to two decimals. */
  @IsOptional()
  @Matches(/^\d{1,9}(\.\d{1,2})?$/, { message: 'Enter an amount in taka' })
  budget?: string;
  /** Left empty by people; bots fill it. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

/** Staff record a lead that came by phone, in person or on social media. */
export class CreateLeadDto extends CreateInquiryDto {
  @IsEnum(LeadSource) source: LeadSource;
}

export class LeadQueryDto {
  @IsOptional() @IsEnum(LeadStatus) status?: LeadStatus;
  @IsOptional() @IsIn(['open']) scope?: 'open';
  @IsOptional() @bool() @IsBoolean() mine?: boolean;
  @IsOptional() @bool() @IsBoolean() overdue?: boolean;
  @IsOptional() @trim() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
}

export class LeadStatusDto {
  @IsEnum(LeadStatus) status: LeadStatus;
  @IsOptional() @trim() @IsString() @MaxLength(1000) note?: string;
  @ValidateIf((o: LeadStatusDto) => o.status === LeadStatus.LOST)
  @trim()
  @IsString()
  @MinLength(3, { message: 'Say why the lead was lost' })
  @MaxLength(300)
  lostReason?: string;
}

export class AssignLeadDto {
  /** null to unassign. */
  @ValidateIf((o: AssignLeadDto) => o.userId !== null)
  @IsUUID()
  userId: string | null;
}

export class LeadNoteDto {
  @IsIn(['NOTE', 'CALL']) type: 'NOTE' | 'CALL';
  @trim() @IsString() @MinLength(3) @MaxLength(2000) note: string;
  /** When to come back to it; null clears it. */
  @IsOptional() @IsDateString() nextFollowUpAt?: string | null;
}

export class ConvertLeadDto {
  @trim() @IsString() @MinLength(3) @MaxLength(40) orderNumber: string;
}
