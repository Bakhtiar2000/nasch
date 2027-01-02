import { isIsoDate } from 'src/common/dhaka-time';
import { openingHoursProblem } from './opening-hours';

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
  /**
   * A non-empty value must be an https address, digits only, opening hours
   * (D-87) or a calendar day, YYYY-MM-DD (D-117).
   */
  format?: 'url' | 'digits' | 'hours' | 'date';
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
  'order.riskHoldScore': {
    type: 'number',
    label: 'Hold risky cash orders from score',
    description:
      'Every cash-on-delivery order gets a risk score from 0 to 100 with its reasons (refused deliveries, rejected orders, many numbers from one browser, a made-up name…). At or above this score it goes on hold for a call; it is still placed and the customer is not told. 0 records scores without holding.',
    unit: 'points',
    integer: true,
    min: 0,
    max: 100,
    default: 50,
    isPublic: false,
  },
  'order.phoneCheckScore': {
    type: 'number',
    label: 'Ask risky cash orders for a text code from score',
    description:
      'At or above this risk score, a cash-on-delivery order is placed only after the customer types the code we text to their number (proves the number is real and theirs). Signed-in customers ordering to their own verified number are not asked. Needs a working SMS provider. 0 never asks.',
    unit: 'points',
    integer: true,
    min: 0,
    max: 100,
    default: 0,
    isPublic: false,
  },
  'order.riskHighValue': {
    type: 'number',
    label: 'Large first cash order from',
    description:
      'A first cash-on-delivery order to a phone at or above this total adds to its risk score.',
    unit: 'BDT',
    integer: true,
    min: 500,
    max: 1000000,
    default: 5000,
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
      'Orders at or after this hour count as placed the next morning: for made-to-order dates, and for the "order by" line and dispatch day on product pages.',
    unit: 'hour (0–23)',
    integer: true,
    min: 0,
    max: 23,
    default: 16,
    isPublic: true,
  },
  'referral.enabled': {
    type: 'boolean',
    label: 'Referral programme',
    description:
      'Customers get a personal code to share. A friend saves a percentage on their first order; when that order is delivered and kept, the customer gets a single-use coupon. Off until you switch it on; rewards already earned are still paid when it is off.',
    default: false,
    isPublic: true,
  },
  'referral.refereePercent': {
    type: 'number',
    label: 'Friend’s discount on a first order',
    description:
      'What a referral code takes off a first order. It applies to every code, including codes shared before a change.',
    unit: 'percent',
    integer: true,
    min: 1,
    max: 50,
    default: 10,
    isPublic: true,
  },
  'referral.refereeMaxDiscount': {
    type: 'number',
    label: 'Most a referral code takes off',
    description: 'In taka. 0 means no maximum.',
    unit: 'BDT',
    integer: true,
    min: 0,
    max: 10000,
    default: 300,
    isPublic: true,
  },
  'referral.rewardAmount': {
    type: 'number',
    label: 'Reward for each friend referred',
    description:
      'The value of the single-use coupon a customer gets when a friend’s first order is delivered and kept for 3 days. It works for 90 days.',
    unit: 'BDT',
    integer: true,
    min: 50,
    max: 5000,
    default: 200,
    isPublic: true,
  },
  'referral.rewardMinSubtotal': {
    type: 'number',
    label: 'Smallest order a reward coupon works on',
    description: 'Basket subtotal in taka. 0 means any order.',
    unit: 'BDT',
    integer: true,
    min: 0,
    max: 50000,
    default: 1000,
    isPublic: true,
  },
  'referral.rewardsPerMonth': {
    type: 'number',
    label: 'Most rewards one customer earns in a month',
    description:
      'Referrals past this in a calendar month (Dhaka time) earn nothing; they are recorded, not paid later.',
    unit: 'rewards',
    integer: true,
    min: 1,
    max: 100,
    default: 5,
    isPublic: false,
  },
  'delivery.insideDhakaDays': {
    type: 'number',
    label: 'Usual delivery time inside Dhaka',
    description:
      'Days from dispatch to the door inside Dhaka, shown on product pages as "arrives by". 0 shows no estimate.',
    unit: 'days',
    integer: true,
    min: 0,
    max: 14,
    default: 0,
    isPublic: true,
  },
  'delivery.outsideDhakaDays': {
    type: 'number',
    label: 'Usual delivery time outside Dhaka',
    description:
      'Days from dispatch to the door elsewhere in Bangladesh, shown on product pages. 0 shows no estimate.',
    unit: 'days',
    integer: true,
    min: 0,
    max: 14,
    default: 0,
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
    description:
      'Shown on the order confirmation and tracking pages, and in the footer beside Coco.',
    maxLength: 30,
    default: '',
    isPublic: true,
  },
  'store.supportEmail': {
    type: 'text',
    label: 'Support email',
    description:
      'Shown on the order confirmation and tracking pages, and in the footer beside Coco.',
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
  // The shop people can visit (D-87). With an address and a city set, the
  // footer shows it and search engines are told about it (LocalBusiness).
  'store.streetAddress': {
    type: 'text',
    label: 'Shop street address',
    description:
      'House, road and area of the shop customers can visit. Leave empty if there is none.',
    maxLength: 160,
    default: '',
    isPublic: true,
  },
  'store.city': {
    type: 'text',
    label: 'Shop city',
    description: 'For example Dhaka.',
    maxLength: 60,
    default: '',
    isPublic: true,
  },
  'store.postalCode': {
    type: 'text',
    label: 'Shop postcode',
    description: 'For example 1212.',
    maxLength: 10,
    default: '',
    isPublic: true,
  },
  'store.openingHours': {
    type: 'text',
    label: 'Shop opening hours',
    description:
      'Days and 24-hour times, groups separated by commas: Sa-Th 10:00-21:00, Fr 15:00-21:00. Days are Mo Tu We Th Fr Sa Su.',
    maxLength: 200,
    default: '',
    format: 'hours',
    isPublic: true,
  },
  'store.mapUrl': {
    type: 'text',
    label: 'Shop map link',
    description: 'The https:// address of the shop on Google Maps.',
    maxLength: 300,
    default: '',
    format: 'url',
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
      'Everyone with console access, the owner included, must turn on two-factor sign-in before the console opens for them. Turn it on for yourself first.',
    default: false,
    isPublic: false,
  },
  'auth.textedCodesPerIpPerDay': {
    type: 'number',
    label: 'Texted codes per connection per day',
    description:
      "At most this many one-time codes (sign-in, password reset, order confirmation, sign-up) are texted from one internet connection in 24 hours. Stops someone running up the SMS bill by typing other people's numbers. Mobile networks put many customers behind one connection, so keep it well above what one household needs.",
    unit: 'codes',
    integer: true,
    min: 1,
    max: 1000,
    default: 50,
    isPublic: false,
  },
  'auth.verifyPhoneAtSignUp': {
    type: 'boolean',
    label: 'Text a code before creating an account',
    description:
      'A new account is made only after the customer types the code texted to their number. Sign-up then no longer tells a stranger whether a number already has an account, and every account starts with a verified phone. Needs a working SMS provider.',
    default: false,
    isPublic: false,
  },
  // D-117: what Coco, the mascot, may say to a visitor on the home page. Each
  // kind of line can be switched off; none of them is ever a pop-up.
  'coco.orderUpdates': {
    type: 'boolean',
    label: 'Coco tells customers about their order',
    description:
      'On the home page, Coco says when an order is placed, being prepared or on its way, and asks how it was after delivery. Only the customer who ordered sees it (their account, or the browser a guest ordered from).',
    default: true,
    isPublic: true,
  },
  'coco.occasions': {
    type: 'boolean',
    label: 'Coco mentions saved occasions',
    description:
      'Coco reminds a signed-in customer of a birthday or other occasion they saved, from a week before.',
    default: true,
    isPublic: true,
  },
  'coco.welcomeBack': {
    type: 'boolean',
    label: 'Coco welcomes people back',
    description:
      'Coco greets returning visitors, and signed-in customers by first name. First-time visitors are never greeted.',
    default: true,
    isPublic: true,
  },
  'coco.basket': {
    type: 'boolean',
    label: 'Coco mentions a basket left from last time',
    description:
      'At most once a week, when someone comes back with items still in their basket.',
    default: true,
    isPublic: true,
  },
  'coco.signInNudge': {
    type: 'boolean',
    label: 'Coco suggests signing in',
    description:
      'At most once a month, to a guest who keeps coming back: signing in lets him remember them on every device.',
    default: true,
    isPublic: true,
  },
  'coco.greetingText': {
    type: 'text',
    label: 'Festival greeting',
    description:
      'A short line Coco says once to every visitor between the two dates below, e.g. "Eid Mubarak! 🌙". Changing the text shows it again. Leave empty for none.',
    maxLength: 60,
    default: '',
    isPublic: true,
  },
  'coco.greetingFrom': {
    type: 'text',
    label: 'Festival greeting from',
    description: 'First day, YYYY-MM-DD (Dhaka time).',
    maxLength: 10,
    default: '',
    format: 'date',
    isPublic: true,
  },
  'coco.greetingTo': {
    type: 'text',
    label: 'Festival greeting until',
    description:
      'Last day, YYYY-MM-DD (Dhaka time). Before the first day, or without both dates, the greeting is not said.',
    maxLength: 10,
    default: '',
    format: 'date',
    isPublic: true,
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
        if (def.format === 'date' && !isIsoDate(value))
          return `${def.label} must be a day written YYYY-MM-DD`;
        if (def.format === 'hours') {
          const problem = openingHoursProblem(value);
          if (problem) return `${def.label}: ${problem}`;
        }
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
