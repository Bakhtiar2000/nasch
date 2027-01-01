import { Transform, Type } from 'class-transformer';
import {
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
} from 'class-validator';
import type { InterestSort } from './report.repository';
import {
  INTEREST_LEVELS,
  PERSON_ID,
  type InterestLevel,
} from './visitor-interest';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  );

export class ReportQueryDto {
  /** Dhaka calendar days, both included; checked by `reportRange`. */
  @IsOptional() @IsString() @MaxLength(10) from?: string;
  @IsOptional() @IsString() @MaxLength(10) to?: string;
  @IsOptional() @trim() @IsString() @MaxLength(200) source?: string;
  @IsOptional() @trim() @IsString() @MaxLength(200) campaign?: string;
}

/** Real-visitor page speed (D-86): the last N days, one kind of screen or both. */
export class WebVitalsQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => Number(value))
  @IsIn([7, 28, 90])
  days?: 7 | 28 | 90;
  @IsOptional() @IsIn(['MOBILE', 'DESKTOP']) device?: 'MOBILE' | 'DESKTOP';
}

/** Product interest (D-114): the same range and filters, and an order. */
export class InterestQueryDto extends ReportQueryDto {
  @IsOptional()
  @IsIn(['viewers', 'notBought', 'basket'])
  sort?: InterestSort;
}

/** The visitor list (D-114). Source filters do not apply: a person has many. */
export class VisitorsQueryDto {
  @IsOptional() @IsString() @MaxLength(10) from?: string;
  @IsOptional() @IsString() @MaxLength(10) to?: string;
  @IsOptional() @IsIn(INTEREST_LEVELS) level?: InterestLevel;
  /** Only people the shop can name. */
  @IsOptional() @IsIn(['yes']) identified?: 'yes';
  /** People who looked at this product in the period. */
  @IsOptional() @IsUUID() productId?: string;
  /** Name, phone or email contains this. */
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page?: number;
}

export class VisitorRangeDto {
  @IsOptional() @IsString() @MaxLength(10) from?: string;
  @IsOptional() @IsString() @MaxLength(10) to?: string;
}

export class PersonParamDto {
  @Matches(PERSON_ID, { message: 'Unknown visitor' }) person: string;
}

export const REPORT_TYPES = [
  'sales',
  'products',
  'sources',
  'interest',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export class ReportTypeDto {
  @IsIn(REPORT_TYPES) type: ReportType;
}
