import { IsBoolean, IsObject, IsOptional } from 'class-validator';

export class SaveIntegrationDto {
  /** field → value; `null` clears; a blank secret keeps the stored one. */
  @IsObject()
  values: Record<string, string | null>;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
