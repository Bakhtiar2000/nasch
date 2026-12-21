import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AuditAction } from 'src/generated/prisma';

/** `GET /audit-log`: newest first, every filter optional. */
export class AuditLogQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNumber?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 25;

  /** A kind of record: "Order", "Product", "StoreSettings"... */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9]{0,79}$/, {
    message: 'entityType must be a record type such as Order or Product',
  })
  entityType?: string;

  /** One record's history. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  entityId?: string;

  /** One person's actions. */
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  /** From this moment (inclusive), ISO 8601. */
  @IsOptional()
  @IsDateString()
  from?: string;

  /** Until this moment (exclusive), ISO 8601. */
  @IsOptional()
  @IsDateString()
  to?: string;

  /** Matches the summary or the route, or an exact record id. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  searchTerm?: string;
}
