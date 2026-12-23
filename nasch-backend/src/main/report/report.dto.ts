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

export const REPORT_TYPES = ['sales', 'products', 'sources'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export class ReportTypeDto {
  @IsIn(REPORT_TYPES) type: ReportType;
}
