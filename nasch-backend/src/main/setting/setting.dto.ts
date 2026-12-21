import { IsObject } from 'class-validator';

export class UpdateSettingsDto {
  /** `{ "store.name": "NASCH" }`; `null` resets a key to its default. */
  @IsObject()
  values!: Record<string, unknown>;
}
