import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PopupFrequency, PopupPages, PopupTrigger } from 'src/generated/prisma';
import { RICH_MAX_NODES } from 'src/main/content/rich-text';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
/** Empty text clears an optional field. */
const blankToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

// The body's shape is checked by `cleanRichDoc` in the service; links, the
// image and the trigger value are checked there too, so a problem is precise.

/** A save sends the whole pop-up: the console edits it as one form. */
export class SavePopupDto {
  @trim() @IsString() @MinLength(1) @MaxLength(80) name: string;
  @trim() @IsString() @MinLength(1) @MaxLength(120) title: string;
  @IsArray() @ArrayMaxSize(RICH_MAX_NODES) body: unknown[];
  @IsOptional() @blankToNull() @IsString() @MaxLength(1000) imageUrl?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(200) imageAlt?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(40) ctaLabel?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(500) ctaHref?:
    string | null;
  @IsOptional() @blankToNull() @IsString() @MaxLength(40) couponCode?:
    string | null;
  @IsEnum(PopupPages) pages: PopupPages;
  @IsEnum(PopupTrigger) trigger: PopupTrigger;
  @IsInt() @Min(0) @Max(120) triggerValue: number;
  @IsEnum(PopupFrequency) frequency: PopupFrequency;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @blankToNull() @IsDateString() startsAt?: string | null;
  @IsOptional() @blankToNull() @IsDateString() endsAt?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(1000) priority?: number;
}
