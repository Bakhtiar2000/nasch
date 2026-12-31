import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditAction } from 'src/generated/prisma';
import { AuditService } from '../audit/audit.service';
import { SettingRepository } from './setting.repository';
import {
  SETTING_KEYS,
  deploymentDefault,
  isSettingKey,
  parseStored,
  settingDefinition,
  validateSettingValue,
  type SettingKey,
  type SettingValue,
} from './setting-registry';

export const SETTINGS_CACHE_MS = 30_000;

@Injectable()
export class SettingService {
  private readonly logger = new Logger(SettingService.name);
  private cache: {
    values: Map<SettingKey, SettingValue>;
    expiresAt: number;
  } | null = null;

  constructor(
    private readonly repository: SettingRepository,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  /** The saved value, else the deployment's default. */
  async get<T extends SettingValue = SettingValue>(
    key: SettingKey,
  ): Promise<T> {
    const own = (await this.ownValues()).get(key);
    return (own ?? this.defaultFor(key).value) as T;
  }

  /** False when the deployment switched the feature off (env `0`): a saved value changes nothing. */
  isEnabled(key: SettingKey): boolean {
    return this.defaultFor(key).enabled;
  }

  async adminView() {
    const own = await this.ownValues({ fresh: true });
    return SETTING_KEYS.map((key) => {
      const def = settingDefinition(key);
      const fallback = this.defaultFor(key);
      const value = own.get(key);
      return {
        key,
        type: def.type,
        label: def.label,
        description: def.description,
        isPublic: def.isPublic,
        ...('unit' in def
          ? { unit: def.unit, integer: def.integer, min: def.min, max: def.max }
          : {}),
        ...('maxLength' in def ? { maxLength: def.maxLength } : {}),
        ...('format' in def ? { format: def.format } : {}),
        value: value ?? fallback.value,
        defaultValue: fallback.value,
        source: value === undefined ? ('default' as const) : ('saved' as const),
        enabledOnServer: fallback.enabled,
      };
    });
  }

  /** What the storefront may read without signing in. */
  async publicView(): Promise<Record<string, SettingValue | null>> {
    const out: Record<string, SettingValue | null> = {};
    for (const key of SETTING_KEYS) {
      if (!settingDefinition(key).isPublic) continue;
      out[key] = this.isEnabled(key) ? await this.get(key) : null;
    }
    return out;
  }

  async update(values: Record<string, unknown>, userId: string) {
    const entries = Object.entries(values);
    if (entries.length === 0)
      throw new HttpException('Nothing to save', HttpStatus.BAD_REQUEST);

    const checked: { key: SettingKey; value: SettingValue | null }[] = [];
    for (const [key, value] of entries) {
      if (!isSettingKey(key))
        throw new HttpException(
          `"${key}" is not a setting`,
          HttpStatus.BAD_REQUEST,
        );
      if (value === null) {
        checked.push({ key, value: null });
        continue;
      }
      const problem = validateSettingValue(key, value);
      if (problem) throw new HttpException(problem, HttpStatus.BAD_REQUEST);
      checked.push({ key, value: value as SettingValue });
    }

    // Requiring two-factor of the team, the person saving included: without
    // it on their own account, the next console request would lock them out.
    if (
      checked.some(
        (c) => c.key === 'auth.requireStaffTwoFactor' && c.value === true,
      ) &&
      !(await this.repository.hasTwoFactor(userId))
    )
      throw new HttpException(
        'Turn on two-factor sign-in for your own account first, then require it of the team.',
        HttpStatus.CONFLICT,
      );

    const before = await this.ownValues({ fresh: true });
    for (const { key, value } of checked) {
      if (value === null) await this.repository.remove(key);
      else await this.repository.upsert(key, value, userId);
    }
    this.cache = null;

    const oldValues: Record<string, unknown> = {};
    const newValues: Record<string, unknown> = {};
    for (const { key, value } of checked) {
      const was = before.get(key) ?? null;
      if (was === value) continue;
      oldValues[key] = was ?? 'default';
      newValues[key] = value ?? 'default';
    }
    if (Object.keys(newValues).length > 0) {
      await this.audit.record({
        action: AuditAction.UPDATE,
        entityType: 'Setting',
        summary: `Settings changed: ${Object.keys(newValues)
          .map((k) => settingDefinition(k as SettingKey).label)
          .join('; ')}`,
        oldValues,
        newValues,
      });
    }
    return this.adminView();
  }

  private defaultFor(key: SettingKey) {
    return deploymentDefault(key, (name) => this.config.get<string>(name));
  }

  private async ownValues(
    options: { fresh?: boolean } = {},
  ): Promise<Map<SettingKey, SettingValue>> {
    if (!options.fresh && this.cache && this.cache.expiresAt > Date.now())
      return this.cache.values;
    const values = new Map<SettingKey, SettingValue>();
    for (const row of await this.repository.findAll()) {
      if (!isSettingKey(row.key)) continue;
      const value = parseStored(row.key, row.value);
      if (value === null) {
        this.logger.warn(
          `Stored setting "${row.key}" no longer fits its definition; using the default`,
        );
        continue;
      }
      values.set(row.key, value);
    }
    this.cache = { values, expiresAt: Date.now() + SETTINGS_CACHE_MS };
    return values;
  }
}
