import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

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

export const REPORT_TYPES = ['sales', 'products', 'sources'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export class ReportTypeDto {
  @IsIn(REPORT_TYPES) type: ReportType;
}
