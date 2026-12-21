/**
 * The only list of operational knobs (D-22): key, type, bounds, default, and
 * whether the storefront may read it. Read with `SettingService.get`, never the
 * `settings` table. A knob that used to be an environment variable keeps it as
 * the deployment default (`0`/`false` there still switches a feature off).
 * Secrets never live here — they are in `integrations`, sealed.
 */
interface Base {
  label: string;
  description: string;
  isPublic: boolean;
  /** Environment variable that supplies the deployment default, if any. */
  env?: string;
}
interface NumberSetting extends Base {
  type: 'number';
  unit: string;
  integer: boolean;
  min: number;
  max: number;
  default: number;
}
interface BooleanSetting extends Base {
  type: 'boolean';
  default: boolean;
}
interface TextSetting extends Base {
  type: 'text';
  maxLength: number;
  default: string;
}
export type SettingDefinition = NumberSetting | BooleanSetting | TextSetting;
export type SettingValue = number | boolean | string;

export const SETTING_REGISTRY = {
  'order.unpaidExpiryMinutes': {
    type: 'number',
    label: 'Unpaid online orders expire after',
    description:
      'An online order not paid within this time is cancelled and its stock goes back on sale. Cash-on-delivery orders never expire.',
    unit: 'minutes',
    integer: true,
    min: 15,
    max: 7 * 24 * 60,
    default: 120,
    env: 'ORDER_UNPAID_EXPIRY_MINUTES',
    isPublic: true,
  },
  'checkout.guestCheckout': {
    type: 'boolean',
    label: 'Allow guest checkout',
    description: 'Let visitors order without creating an account.',
    default: true,
    isPublic: true,
  },
  'checkout.emailRequired': {
    type: 'boolean',
    label: 'Require an email at checkout',
    description:
      'Off: a phone number is enough (most customers here use only a phone).',
    default: false,
    isPublic: true,
  },
  'store.name': {
    type: 'text',
    label: 'Store name',
    description: 'Shown in emails, invoices and the footer.',
    maxLength: 60,
    default: 'NASCH',
    isPublic: true,
  },
  'store.supportPhone': {
    type: 'text',
    label: 'Support phone',
    description: 'Shown on the order confirmation and tracking pages.',
    maxLength: 30,
    default: '',
    isPublic: true,
  },
  'store.supportEmail': {
    type: 'text',
    label: 'Support email',
    description: 'Shown on the order confirmation and tracking pages.',
    maxLength: 120,
    default: '',
    isPublic: true,
  },
  'store.whatsappNumber': {
    type: 'text',
    label: 'WhatsApp number',
    description:
      'International format, digits only. Used for "chat with us" links.',
    maxLength: 20,
    default: '',
    isPublic: true,
  },
  'auth.requireStaffTwoFactor': {
    type: 'boolean',
    label: 'Require two-factor for the team',
    description:
      'Team members must turn on two-factor sign-in before using the console.',
    default: false,
    isPublic: false,
  },
  'feature.loyalty': {
    type: 'boolean',
    label: 'Loyalty programme',
    description:
      'Points and rewards. Off until the business is ready to run it.',
    default: false,
    isPublic: true,
  },
  'feature.waitingRoom': {
    type: 'boolean',
    label: 'Waiting room',
    description:
      'Queue visitors during extreme demand. Off by default; built only if load tests show the need.',
    default: false,
    isPublic: true,
  },
} as const satisfies Record<string, SettingDefinition>;

export type SettingKey = keyof typeof SETTING_REGISTRY;
export const SETTING_KEYS = Object.keys(SETTING_REGISTRY) as SettingKey[];
export const isSettingKey = (key: string): key is SettingKey =>
  (SETTING_KEYS as string[]).includes(key);
export const settingDefinition = (key: SettingKey): SettingDefinition =>
  SETTING_REGISTRY[key];

/** The deployment's value: the environment variable when set and sane, else the default. */
export function deploymentDefault(
  key: SettingKey,
  readEnv: (name: string) => string | undefined,
): { value: SettingValue; enabled: boolean } {
  const def = settingDefinition(key);
  const raw = def.env ? readEnv(def.env)?.trim() : undefined;
  if (def.type !== 'number' || raw === undefined || raw === '')
    return { value: def.default, enabled: true };
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return { value: def.default, enabled: true };
  // 0 or less switches the feature off for the whole deployment.
  if (parsed <= 0) return { value: def.default, enabled: false };
  return { value: def.integer ? Math.round(parsed) : parsed, enabled: true };
}

/** A sentence saying why `value` is not acceptable, or null when it is. */
export function validateSettingValue(
  key: SettingKey,
  value: unknown,
): string | null {
  const def = settingDefinition(key);
  switch (def.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value))
        return `${def.label} must be a number`;
      if (def.integer && !Number.isInteger(value))
        return `${def.label} must be a whole number of ${def.unit}`;
      if (value < def.min || value > def.max)
        return `${def.label} must be between ${def.min} and ${def.max} ${def.unit}`;
      return null;
    case 'boolean':
      return typeof value === 'boolean'
        ? null
        : `${def.label} must be true or false`;
    case 'text':
      if (typeof value !== 'string') return `${def.label} must be text`;
      if (value.length > def.maxLength)
        return `${def.label} must be at most ${def.maxLength} characters`;
      // Settings reach emails and pages: no markup, no control characters.
      // eslint-disable-next-line no-control-regex
      if (/[<>\u0000-\u001f]/.test(value))
        return `${def.label} cannot contain markup or control characters`;
      return null;
  }
}

/** A stored value that no longer fits its definition is ignored (the default applies). */
export function parseStored(
  key: SettingKey,
  stored: unknown,
): SettingValue | null {
  return validateSettingValue(key, stored) === null
    ? (stored as SettingValue)
    : null;
}
