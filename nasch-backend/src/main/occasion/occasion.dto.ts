import { Transform } from 'class-transformer';
import {
  Equals,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  MAX_DAYS_BEFORE,
  MIN_DAYS_BEFORE,
  OCCASION_LABEL_MAX,
} from './occasion-rules';

export class CreateOccasionDto {
  /** "Amma's birthday". Plain text: whitespace runs collapse. */
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.replace(/\s+/g, ' ').trim()
      : (value as unknown),
  )
  @IsString()
  @MinLength(1)
  @MaxLength(OCCASION_LABEL_MAX)
  label!: string;

  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  /** Checked against the month in the service (31 April is refused). */
  @IsInt()
  @Min(1)
  @Max(31)
  day!: number;

  @IsOptional()
  @IsInt()
  @Min(MIN_DAYS_BEFORE)
  @Max(MAX_DAYS_BEFORE)
  daysBefore?: number;

  /** Asking for the reminder is the consent to receive it; it is recorded. */
  @Equals(true, { message: 'Tick the box to get this reminder' })
  consent!: true;
}
