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
  /** A non-empty value must be an https address, or digits only. */
  format?: 'url' | 'digits';
}
export type SettingDefinition = NumberSetting | BooleanSetting | TextSetting;
export type SettingValue = number | boolean | string;

export const SETTING_REGISTRY = {
  'cartReminder.enabled': {
    type: 'boolean',
    label: 'Remind customers about baskets they left',
    description:
      'Signed-in customers who agreed to offers get a reminder by email or SMS. Off until you switch it on.',
    default: false,
    isPublic: false,
  },
  'cartReminder.firstAfterHours': {
    type: 'number',
    label: 'First reminder after',
    description: 'How long a basket sits untouched before the first reminder.',
    unit: 'hours',
    integer: true,
    min: 1,
    max: 72,
    default: 3,
    isPublic: false,
  },
  'cartReminder.repeatAfterHours': {
    type: 'number',
    label: 'Next reminder after',
    description: 'Time between one reminder and the next.',
    unit: 'hours',
    integer: true,
    min: 6,
    max: 168,
    default: 24,
    isPublic: false,
  },
  'cartReminder.maxReminders': {
    type: 'number',
    label: 'Reminders per basket',
    description:
      'At most this many for one basket; changing the basket starts again.',
    unit: 'reminders',
    integer: true,
    min: 1,
    max: 3,
    default: 2,
    isPublic: false,
  },
  'cartReminder.stopAfterDays': {
    type: 'number',
    label: 'Stop reminding after',
    description: 'A basket untouched for longer than this is left alone.',
    unit: 'days',
    integer: true,
    min: 1,
    max: 30,
    default: 7,
    isPublic: false,
  },
  'segments.newWithinDays': {
    type: 'number',
    label: 'New customer for',
    description:
      'A customer counts as new for this long after creating an account.',
    unit: 'days',
    integer: true,
    min: 1,
    max: 365,
    default: 30,
    isPublic: false,
  },
  'segments.highValueMinSpend': {
    type: 'number',
    label: 'High-value customer from',
    description:
      'Money received from the customer (paid, less refunds) at or above this amount.',
    unit: 'BDT',
    integer: true,
    min: 1,
    max: 10000000,
    default: 10000,
    isPublic: false,
  },
  'segments.frequentMinOrders': {
    type: 'number',
    label: 'Frequent customer at',
    description:
      'At least this many orders (not cancelled or refused) inside the window below.',
    unit: 'orders',
    integer: true,
    min: 2,
    max: 100,
    default: 3,
    isPublic: false,
  },
  'segments.frequentWithinDays': {
    type: 'number',
    label: 'Frequent-customer window',
    description: 'The window the order count above is taken over.',
    unit: 'days',
    integer: true,
    min: 7,
    max: 365,
    default: 90,
    isPublic: false,
  },
  'segments.atRiskAfterDays': {
    type: 'number',
    label: 'At risk after',
    description:
      'A returning customer whose last order is older than this is at risk (until they become inactive).',
    unit: 'days',
    integer: true,
    min: 7,
    max: 365,
    default: 45,
    isPublic: false,
  },
  'segments.inactiveAfterDays': {
    type: 'number',
    label: 'Inactive after',
    description: 'No order for this long (or never, for an account this old).',
    unit: 'days',
    integer: true,
    min: 14,
    max: 730,
    default: 90,
    isPublic: false,
  },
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
  'order.duplicateWindowMinutes': {
    type: 'number',
    label: 'Hold repeat orders placed within',
    description:
      'A second order with the same phone, delivery address and basket inside this time goes on hold for a person to check (it is still placed, and the customer is not told). 0 switches this off.',
    unit: 'minutes',
    integer: true,
    min: 0,
    max: 24 * 60,
    default: 30,
    isPublic: false,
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
  'delivery.cutoffHour': {
    type: 'number',
    label: 'Daily order cut-off (Dhaka hour)',
    description:
      'Made-to-order items ordered at or after this hour count as ordered the next morning.',
    unit: 'hour (0–23)',
    integer: true,
    min: 0,
    max: 23,
    default: 16,
    isPublic: true,
  },
  'delivery.maxDaysAhead': {
    type: 'number',
    label: 'Furthest delivery date offered',
    description: 'How many days ahead a customer may choose a delivery date.',
    unit: 'days',
    integer: true,
    min: 1,
    max: 60,
    default: 14,
    isPublic: true,
  },
  'returns.windowDays': {
    type: 'number',
    label: 'Return window',
    description:
      'Days after delivery a customer may ask to return packaged items. Damaged or wrong items are always accepted; cakes only then.',
    unit: 'days',
    integer: true,
    min: 0,
    max: 60,
    default: 7,
    isPublic: true,
  },
  'store.name': {
    type: 'text',
    label: 'Store name',
    description: 'Shown in emails, invoices and the footer.',
    maxLength: 60,
    default: 'Nasch Chocolate',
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
      'International format, digits only (8801…). Shows the WhatsApp chat button on every shop page.',
    maxLength: 20,
    default: '',
    format: 'digits',
    isPublic: true,
  },
  'store.whatsappMessage': {
    type: 'text',
    label: 'WhatsApp first message',
    description:
      'Written for the customer when they open the chat; they can change it before sending.',
    maxLength: 160,
    default: 'Hello! I have a question about your chocolates.',
    isPublic: true,
  },
  // Social profiles (D-77): each one set shows its icon in the footer and on
  // the contact pages. Leave empty to hide it.
  'social.facebook': {
    type: 'text',
    label: 'Facebook page',
    description: 'The full https:// address of the page.',
    maxLength: 200,
    default: '',
    format: 'url',
    isPublic: true,
  },
  'social.instagram': {
    type: 'text',
    label: 'Instagram',
    description: 'The full https:// address of the profile.',
    maxLength: 200,
    default: '',
    format: 'url',
    isPublic: true,
  },
  'social.tiktok': {
    type: 'text',
    label: 'TikTok',
    description: 'The full https:// address of the profile.',
    maxLength: 200,
    default: '',
    format: 'url',
    isPublic: true,
  },
  'social.youtube': {
    type: 'text',
    label: 'YouTube',
    description: 'The full https:// address of the channel.',
    maxLength: 200,
    default: '',
    format: 'url',
    isPublic: true,
  },
  'social.x': {
    type: 'text',
    label: 'X (Twitter)',
    description: 'The full https:// address of the profile.',
    maxLength: 200,
    default: '',
    format: 'url',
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

const isHttps = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
};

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
      if (value !== '' && 'format' in def) {
        if (def.format === 'digits' && !/^\d{8,15}$/.test(value))
          return `${def.label} must be 8–15 digits, in international format`;
        if (def.format === 'url' && !isHttps(value))
          return `${def.label} must be a full https:// address`;
      }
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
