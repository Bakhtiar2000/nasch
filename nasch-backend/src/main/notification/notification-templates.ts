export type Lang = 'bn' | 'en';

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

/** Digits for display only: the stored number stays Latin. */
const money = (v: string, lang: Lang) => {
  const n = Number(v);
  return (
    '৳' +
    new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-BD', {
      maximumFractionDigits: 2,
    }).format(Number.isFinite(n) ? n : 0)
  );
};

const LINES: Record<Template, Record<Lang, (d: OrderMessageData) => string>> = {
  ORDER_PLACED: {
    en: (d) =>
      `Thank you, ${d.name}! We received your order ${d.orderNumber} (total ${money(d.total, 'en')}, cash on delivery). We will contact you shortly to confirm it.`,
    bn: (d) =>
      `ধন্যবাদ, ${d.name}! আপনার অর্ডার ${d.orderNumber} (মোট ${money(d.total, 'bn')}, ক্যাশ অন ডেলিভারি) পেয়েছি। নিশ্চিত করতে শীঘ্রই যোগাযোগ করব।`,
  },
  ORDER_CONFIRMED: {
    en: (d) =>
      `Your NASCH order ${d.orderNumber} is confirmed. We are getting it ready.`,
    bn: (d) =>
      `আপনার NASCH অর্ডার ${d.orderNumber} নিশ্চিত হয়েছে। আমরা প্রস্তুত করছি।`,
  },
  ORDER_SHIPPED: {
    en: (d) => `Your NASCH order ${d.orderNumber} is on its way.`,
    bn: (d) => `আপনার NASCH অর্ডার ${d.orderNumber} পথে আছে।`,
  },
  ORDER_OUT_FOR_DELIVERY: {
    en: (d) =>
      `Your NASCH order ${d.orderNumber} is out for delivery today. Please keep your phone nearby.`,
    bn: (d) =>
      `আপনার NASCH অর্ডার ${d.orderNumber} আজ ডেলিভারির জন্য বেরিয়েছে। ফোন কাছে রাখুন।`,
  },
  ORDER_DELIVERED: {
    en: (d) =>
      `Your NASCH order ${d.orderNumber} was delivered. We hope you enjoy every bite!`,
    bn: (d) =>
      `আপনার NASCH অর্ডার ${d.orderNumber} পৌঁছে গেছে। আশা করি প্রতিটি কামড় উপভোগ করবেন!`,
  },
  ORDER_CANCELLED: {
    en: (d) =>
      `Your NASCH order ${d.orderNumber} was cancelled.${d.reason ? ` Reason: ${d.reason}` : ''}`,
    bn: (d) =>
      `আপনার NASCH অর্ডার ${d.orderNumber} বাতিল হয়েছে।${d.reason ? ` কারণ: ${d.reason}` : ''}`,
  },
  ORDER_REJECTED: {
    en: (d) =>
      `Sorry, we could not accept your NASCH order ${d.orderNumber}.${d.reason ? ` ${d.reason}` : ''}`,
    bn: (d) =>
      `দুঃখিত, আপনার NASCH অর্ডার ${d.orderNumber} গ্রহণ করা সম্ভব হয়নি।${d.reason ? ` ${d.reason}` : ''}`,
  },
};

const SUBJECT: Record<
  Template,
  Record<Lang, (d: OrderMessageData) => string>
> = Object.fromEntries(
  TEMPLATES.map((t) => [
    t,
    {
      en: (d: OrderMessageData) => `NASCH order ${d.orderNumber}`,
      bn: (d: OrderMessageData) => `NASCH অর্ডার ${d.orderNumber}`,
    },
  ]),
) as never;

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

export type MessageData =
  OrderMessageData | StockMessageData | ConfirmMessageData | CartMessageData;

export const CART_REMINDER = 'CART_REMINDER';

function cartMessage(lang: Lang, d: CartMessageData) {
  const off = d.unsubscribe
    ? lang === 'bn'
      ? `\nএমন বার্তা আর চান না? ${d.unsubscribe}`
      : `\nNo more messages like this: ${d.unsubscribe}`
    : '';
  return lang === 'bn'
    ? {
        subject: 'আপনার ঝুড়িতে কিছু অপেক্ষা করছে',
        text: `${d.name}, আপনার ঝুড়িতে ${new Intl.NumberFormat('bn-BD').format(d.items)}টি পণ্য রয়ে গেছে। দেখে নিন: ${d.link}${off}`,
      }
    : {
        subject: 'Something is waiting in your basket',
        text: `${d.name}, you left ${d.items} item${d.items === 1 ? '' : 's'} in your basket. Pick up where you left off: ${d.link}${off}`,
      };
}

export const NEWSLETTER_CONFIRM = 'NEWSLETTER_CONFIRM';

function confirmMessage(lang: Lang, d: ConfirmMessageData) {
  return lang === 'bn'
    ? {
        subject: 'NASCH নিউজলেটার নিশ্চিত করুন',
        text: `NASCH-এর খবর ও অফার পেতে নিচের লিংকে গিয়ে নিশ্চিত করুন। আপনি না চাইলে কিছু করতে হবে না; লিংকটি ৪৮ ঘণ্টা কাজ করবে।\n${d.link}`,
      }
    : {
        subject: 'Confirm your NASCH newsletter',
        text: `Confirm that you would like news and offers from NASCH by opening this link. If you did not ask for this, do nothing; the link works for 48 hours.\n${d.link}`,
      };
}

export const STOCK_TEMPLATE = 'BACK_IN_STOCK';

function stockMessage(lang: Lang, d: StockMessageData) {
  return lang === 'bn'
    ? {
        subject: `${d.product} আবার পাওয়া যাচ্ছে`,
        text: `${d.name}, আপনি যেটির অপেক্ষায় ছিলেন সেই ${d.product} আবার পাওয়া যাচ্ছে। সীমিত পরিমাণ।\nদেখুন: ${d.link}`,
      }
    : {
        subject: `${d.product} is back`,
        text: `${d.name}, ${d.product} is back in stock. Quantities are limited.\nSee it: ${d.link}`,
      };
}

export function renderMessage(
  template: string,
  lang: Lang,
  data: MessageData,
): { subject: string; text: string } {
  if (template === STOCK_TEMPLATE)
    return stockMessage(lang, data as StockMessageData);
  if (template === NEWSLETTER_CONFIRM)
    return confirmMessage(lang, data as ConfirmMessageData);
  if (template === CART_REMINDER)
    return cartMessage(lang, data as CartMessageData);
  return renderOrderMessage(template, lang, data as OrderMessageData);
}

function renderOrderMessage(
  template: string,
  lang: Lang,
  data: OrderMessageData,
): { subject: string; text: string } {
  if (!(TEMPLATES as readonly string[]).includes(template))
    throw new Error(`Unknown notification template "${template}"`);
  const t = template as Template;
  const text = LINES[t][lang](data);
  const link = data.link
    ? `\n${lang === 'bn' ? 'অর্ডার দেখুন' : 'View your order'}: ${data.link}`
    : '';
  return { subject: SUBJECT[t][lang](data), text: text + link };
}

/** Retry schedule: 1 min, 5 min, 30 min, 2 h, then give up. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000];
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

export function nextAttempt(attempts: number, now: Date): Date | null {
  const delay = RETRY_DELAYS_MS[attempts - 1];
  return delay === undefined ? null : new Date(now.getTime() + delay);
}
