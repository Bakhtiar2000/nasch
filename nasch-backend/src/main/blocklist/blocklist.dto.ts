import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { BlockKind } from 'src/generated/prisma';
import { BdPhone } from 'src/common/bd-phone';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

const reason = () =>
  MinLength(3, { message: 'Say why, for whoever reads it later' });

/** Block what an order was sent to: any of its phone, address and browser. */
export class BlockFromOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(BlockKind, { each: true })
  kinds: BlockKind[];
  @trim() @IsString() @reason() @MaxLength(300) reason: string;
}

/** Block a phone number someone reported (no order needed). */
export class BlockPhoneDto {
  @BdPhone() phone: string;
  @trim() @IsString() @reason() @MaxLength(300) reason: string;
}

export class BlocklistQueryDto {
  @IsOptional() @trim() @IsString() @MaxLength(60) searchTerm?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageNumber?: number;
}
