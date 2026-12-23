import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import type { CustomerSort } from './customer.repository';
import { SEGMENTS, TAG_MAX, type SegmentKey } from './segment-rules';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export const SORTS: readonly CustomerSort[] = [
  'joined',
  'spent',
  'lastOrder',
  'orders',
];

/** Segment, tag and search combine: that is the custom filter. */
export class CustomerQueryDto {
  @IsOptional() @trim() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsIn(SEGMENTS) segment?: SegmentKey;
  @IsOptional() @IsUUID() tagId?: string;
  @IsOptional() @IsIn(SORTS) sort?: CustomerSort;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
}

export class CreateTagDto {
  @trim() @IsString() @MaxLength(TAG_MAX) name: string;
}
