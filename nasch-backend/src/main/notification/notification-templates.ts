export interface OrderMessageData {
  name: string;
  orderNumber: string;
  total: string;
  status?: string;
  reason?: string;
  /** A signed link to the order page, when one could be made. */
  link?: string;
}

export const TEMPLATES = [
  'ORDER_PLACED',
  'ORDER_CONFIRMED',
  'ORDER_SHIPPED',
  'ORDER_OUT_FOR_DELIVERY',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'ORDER_REJECTED',
] as const;
export type Template = (typeof TEMPLATES)[number];

/** The template an order status change sends, if it sends one. */
export const templateForStatus = (status: string): Template | null => {
  const t = `ORDER_${status}` as Template;
  return (TEMPLATES as readonly string[]).includes(t) ? t : null;
};

const money = (v: string) => {
  const n = Number(v);
  return (
    '৳' +
    new Intl.NumberFormat('en-BD', { maximumFractionDigits: 2 }).format(
      Number.isFinite(n) ? n : 0,
    )
  );
};

/** Every message is English (D-72). */
const LINES: Record<Template, (d: OrderMessageData) => string> = {
  ORDER_PLACED: (d) =>
    `Thank you, ${d.name}! We received your order ${d.orderNumber} (total ${money(d.total)}, cash on delivery). We will contact you shortly to confirm it.`,
  ORDER_CONFIRMED: (d) =>
    `Your Nasch Chocolate order ${d.orderNumber} is confirmed. We are getting it ready.`,
  ORDER_SHIPPED: (d) =>
    `Your Nasch Chocolate order ${d.orderNumber} is on its way.`,
  ORDER_OUT_FOR_DELIVERY: (d) =>
    `Your Nasch Chocolate order ${d.orderNumber} is out for delivery today. Please keep your phone nearby.`,
  ORDER_DELIVERED: (d) =>
    `Your Nasch Chocolate order ${d.orderNumber} was delivered. We hope you enjoy every bite!`,
  ORDER_CANCELLED: (d) =>
    `Your Nasch Chocolate order ${d.orderNumber} was cancelled.${d.reason ? ` Reason: ${d.reason}` : ''}`,
  ORDER_REJECTED: (d) =>
    `Sorry, we could not accept your Nasch Chocolate order ${d.orderNumber}.${d.reason ? ` ${d.reason}` : ''}`,
};

/** A back-in-stock alert: the customer asked for it, so it is not promotional. */
export interface StockMessageData {
  name: string;
  product: string;
  link: string;
}

/** The newsletter double opt-in email. */
export interface ConfirmMessageData {
  link: string;
}

/** A reminder about a basket left behind (promotional: consent-checked). */
export interface CartMessageData {
  name: string;
  items: number;
  link: string;
  /** Required on email: every promotional email carries it. */
  unsubscribe?: string;
}

/** A shopper's product question was answered (D-90): they asked, so it is not promotional. */
export interface QuestionMessageData {
  name: string;
  product: string;
  link: string;
}

/** An occasion reminder the customer set up (D-100): asked for, consent recorded. */
export interface OccasionMessageData {
  name: string;
  label: string;
  /** "Saturday 2 January". */
  date: string;
  daysLeft: number;
  link: string;
  /** Where the reminder is changed or deleted; every message carries it. */
  manage: string;
}

/** A referral reward (D-105): someone the customer referred kept their first order. */
export interface ReferralMessageData {
  name: string;
  /** "৳200". */
  amount: string;
  code: string;
  /** "Sunday 29 March": the last day the code works. */
  until: string;
  /** "৳1,000", or null when there is no minimum. */
  minimum: string | null;
  link: string;
}

export type MessageData =
  | OrderMessageData
  | StockMessageData
  | ConfirmMessageData
  | CartMessageData
  | QuestionMessageData
  | OccasionMessageData
  | ReferralMessageData;

export const QUESTION_ANSWERED = 'QUESTION_ANSWERED';

function questionMessage(d: QuestionMessageData) {
  return {
    subject: `Your question about ${d.product} is answered`,
    text: `${d.name}, we answered your question about ${d.product}.\nRead it: ${d.link}`,
  };
}

export const OCCASION_REMINDER = 'OCCASION_REMINDER';

function occasionMessage(d: OccasionMessageData) {
  const when = d.daysLeft === 1 ? 'tomorrow' : `in ${d.daysLeft} days`;
  return {
    subject: `${d.label} is ${when}`,
    text: `${d.name}, a reminder you asked for: ${d.label} is ${when}, on ${d.date}. Send something sweet: ${d.link}\nChange or stop this reminder: ${d.manage}`,
  };
}

export const REFERRAL_REWARD = 'REFERRAL_REWARD';

function referralMessage(d: ReferralMessageData) {
  const minimum = d.minimum ? ` on an order of ${d.minimum} or more` : '';
  return {
    subject: `You earned ${d.amount} off`,
    text: `${d.name}, someone you referred enjoyed their first order. Here is ${d.amount} off your next one${minimum}: use code ${d.code} by ${d.until}.\nShop: ${d.link}`,
  };
}

export const CART_REMINDER = 'CART_REMINDER';

function cartMessage(d: CartMessageData) {
  const off = d.unsubscribe
    ? `\nNo more messages like this: ${d.unsubscribe}`
    : '';
  return {
    subject: 'Something is waiting in your basket',
    text: `${d.name}, you left ${d.items} item${d.items === 1 ? '' : 's'} in your basket. Pick up where you left off: ${d.link}${off}`,
  };
}

export const NEWSLETTER_CONFIRM = 'NEWSLETTER_CONFIRM';

function confirmMessage(d: ConfirmMessageData) {
  return {
    subject: 'Confirm your Nasch Chocolate newsletter',
    text: `Confirm that you would like news and offers from Nasch Chocolate by opening this link. If you did not ask for this, do nothing; the link works for 48 hours.\n${d.link}`,
  };
}

export const STOCK_TEMPLATE = 'BACK_IN_STOCK';

function stockMessage(d: StockMessageData) {
  return {
    subject: `${d.product} is back`,
    text: `${d.name}, ${d.product} is back in stock. Quantities are limited.\nSee it: ${d.link}`,
  };
}

export function renderMessage(
  template: string,
  data: MessageData,
): { subject: string; text: string } {
  if (template === STOCK_TEMPLATE)
    return stockMessage(data as StockMessageData);
  if (template === NEWSLETTER_CONFIRM)
    return confirmMessage(data as ConfirmMessageData);
  if (template === CART_REMINDER) return cartMessage(data as CartMessageData);
  if (template === QUESTION_ANSWERED)
    return questionMessage(data as QuestionMessageData);
  if (template === OCCASION_REMINDER)
    return occasionMessage(data as OccasionMessageData);
  if (template === REFERRAL_REWARD)
    return referralMessage(data as ReferralMessageData);
  return renderOrderMessage(template, data as OrderMessageData);
}

function renderOrderMessage(
  template: string,
  data: OrderMessageData,
): { subject: string; text: string } {
  if (!(TEMPLATES as readonly string[]).includes(template))
    throw new Error(`Unknown notification template "${template}"`);
  const t = template as Template;
  const link = data.link ? `\nView your order: ${data.link}` : '';
  return {
    subject: `Nasch Chocolate order ${data.orderNumber}`,
    text: LINES[t](data) + link,
  };
}
/** Retry schedule: 1 min, 5 min, 30 min, 2 h, then give up. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000];
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

export function nextAttempt(attempts: number, now: Date): Date | null {
  const delay = RETRY_DELAYS_MS[attempts - 1];
  return delay === undefined ? null : new Date(now.getTime() + delay);
}
