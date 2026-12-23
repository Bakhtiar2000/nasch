import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { StockTakeStatus } from 'src/generated/prisma';

export class OpenStockTakeDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(300)
  note?: string;
  /** Count only these; all stocked variants when left out. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @IsUUID('all', { each: true })
  variantIds?: string[];
}

export class CountLineDto {
  @IsUUID() variantId: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) counted: number;
}

export class RecordCountsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  lines: CountLineDto[];
}

export class StockTakeListQueryDto {
  @IsOptional() @IsEnum(StockTakeStatus) status?: StockTakeStatus;
}
