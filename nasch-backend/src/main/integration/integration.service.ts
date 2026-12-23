import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SecretBox } from 'src/lib/secret-box';
import { AuditService } from 'src/main/audit/audit.service';
import { AuditAction } from 'src/generated/prisma';
import { INTEGRATIONS, integrationDef } from './integration-registry';
import { IntegrationRepository } from './integration.repository';

export interface IntegrationView {
  key: string;
  label: string;
  enabled: boolean;
  fields: {
    key: string;
    label: string;
    secret: boolean;
    required: boolean;
    /** Plain fields only. Secrets are never returned — only whether one is set. */
    value: string | null;
    isSet: boolean;
  }[];
}

type Values = Record<string, string | undefined>;

@Injectable()
export class IntegrationService {
  constructor(
    private readonly repo: IntegrationRepository,
    private readonly box: SecretBox,
    private readonly audit: AuditService,
  ) {}

  private unseal(sealed: string | null): Record<string, string> {
    if (!sealed) return {};
    try {
      return JSON.parse(this.box.decrypt(sealed)) as Record<string, string>;
    } catch {
      // A lost/rotated key: report "not set", let the owner re-enter.
      return {};
    }
  }

  async list(): Promise<IntegrationView[]> {
    const rows = new Map((await this.repo.findAll()).map((r) => [r.key, r]));
    return INTEGRATIONS.map((def) => {
      const row = rows.get(def.key);
      const config = (row?.config ?? {}) as Record<string, string>;
      const secrets = this.unseal(row?.secretSealed ?? null);
      return {
        key: def.key,
        label: def.label,
        enabled: row?.enabled ?? false,
        fields: def.fields.map((f) => ({
          key: f.key,
          label: f.label,
          secret: !!f.secret,
          required: !!f.required,
          value: f.secret ? null : (config[f.key] ?? null),
          isSet: f.secret ? !!secrets[f.key] : !!config[f.key],
        })),
      };
    });
  }

  /**
   * Partial save: a plain field is replaced when sent; a secret is replaced
   * only when a non-empty value is sent (blank keeps the stored one), and
   * `null` clears it. Enabling needs every required field set.
   */
  async save(
    key: string,
    input: { values: Record<string, string | null>; enabled?: boolean },
    userId: string,
  ): Promise<IntegrationView> {
    const def = integrationDef(key);
    if (!def) throw new NotFoundException('Unknown integration');
    const known = new Set(def.fields.map((f) => f.key));
    const unknown = Object.keys(input.values).filter((k) => !known.has(k));
    if (unknown.length)
      throw new BadRequestException(`Unknown field: ${unknown[0]}`);

    const row = await this.repo.find(key);
    const config = { ...((row?.config ?? {}) as Values) } as Record<
      string,
      string
    >;
    const secrets = this.unseal(row?.secretSealed ?? null);
    const changed: string[] = [];

    for (const f of def.fields) {
      if (!(f.key in input.values)) continue;
      const v = input.values[f.key];
      if (f.secret) {
        if (v === null) {
          delete secrets[f.key];
          changed.push(f.key);
        } else if (typeof v === 'string' && v.trim() !== '') {
          secrets[f.key] = v;
          changed.push(f.key);
        }
      } else if (v === null || (typeof v === 'string' && v.trim() === '')) {
        delete config[f.key];
        changed.push(f.key);
      } else if (typeof v === 'string' && config[f.key] !== v.trim()) {
        config[f.key] = v.trim();
        changed.push(f.key);
      }
    }

    const enabled = input.enabled ?? row?.enabled ?? false;
    if (enabled) {
      const missing = def.fields.filter((f) =>
        f.secret ? !secrets[f.key] : f.required && !config[f.key],
      );
      if (missing.length)
        throw new BadRequestException(
          `Set ${missing.map((m) => m.label).join(', ')} before enabling`,
        );
    }

    const sealed = Object.keys(secrets).length
      ? this.box.encrypt(JSON.stringify(secrets))
      : null;
    await this.repo.upsert(key, {
      config,
      secretSealed: sealed,
      enabled,
      updatedBy: userId,
    });

    if (changed.length || enabled !== (row?.enabled ?? false)) {
      // Field *names* only — never a value, plain or secret.
      await this.audit.record({
        entityType: 'Integration',
        entityId: key,
        action: AuditAction.UPDATE,
        summary: `${def.label} settings changed (${changed.join(', ') || 'enabled flag'})`,
        newValues: { enabled, fields: changed },
      });
    }
    return (await this.list()).find((i) => i.key === key)!;
  }

  /** For server code that must call the provider. Never returned by an API. */
  async resolve(
    key: string,
  ): Promise<
    | { enabled: true; values: Record<string, string> }
    | { enabled: false; values: null }
  > {
    const row = await this.repo.find(key);
    if (!row?.enabled) return { enabled: false, values: null };
    return {
      enabled: true,
      values: {
        ...((row.config ?? {}) as Record<string, string>),
        ...this.unseal(row.secretSealed),
      },
    };
  }
}
