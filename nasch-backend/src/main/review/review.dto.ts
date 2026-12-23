import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ReviewStatus } from 'src/generated/prisma';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Plain text only: it is rendered as text, never as HTML. */
export class CreateReviewDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @trim() @IsString() @MaxLength(120) title?: string;
  @trim()
  @IsString()
  @MinLength(10, { message: 'Write at least 10 characters' })
  @MaxLength(2000)
  body: string;
}

export class ReviewPageQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
  /** Read by resolveLocale; accepted so the storefront can always send it. */
  @IsOptional() @IsString() lang?: string;
}

export class AdminReviewQueryDto {
  @IsOptional() @IsEnum(ReviewStatus) status?: ReviewStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
}

export class ModerateReviewDto {
  @IsEnum(ReviewStatus) status: ReviewStatus;
  /** Required to reject: the customer sees it. */
  @IsOptional() @trim() @IsString() @MaxLength(300) note?: string;
}
