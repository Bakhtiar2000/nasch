import { createHmac } from 'crypto';

/** A touch as the browser saw it: URL parameters, referrer and landing page. */
export interface RawTouch {
  source?: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  referrer?: string;
  landingPath?: string;
  at?: string;
}

/** A touch as the server keeps it. `source`/`medium` are always set. */
export interface Touch {
  source: string;
  medium: string;
  campaign: string | null;
  content: string | null;
  term: string | null;
  referrerHost: string | null;
  landingPath: string | null;
  at: string | null;
}

export const DIRECT = '(direct)';

const SEARCH: [string, RegExp][] = [
  ['google', /(^|\.)google\.[a-z.]+$/],
  ['bing', /(^|\.)bing\.com$/],
  ['yahoo', /(^|\.)yahoo\.[a-z.]+$/],
  ['duckduckgo', /(^|\.)duckduckgo\.com$/],
];
const SOCIAL: [string, RegExp][] = [
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/],
  ['instagram', /(^|\.)instagram\.com$/],
  ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/],
  ['tiktok', /(^|\.)tiktok\.com$/],
  ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/],
  ['x', /(^|\.)(twitter\.com|x\.com|t\.co)$/],
  ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$/],
];

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;

function clean(v: unknown, max = 100): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(CONTROL, '').trim().slice(0, max);
  return s || null;
}

/** The referrer's host, without "www.", or null if it is not a web URL. */
export function referrerHost(referrer: unknown): string | null {
  const r = clean(referrer, 2000);
  if (!r) return null;
  try {
    const u = new URL(r);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/** A site path only: query and fragment can carry personal data. */
export function landingPath(v: unknown): string | null {
  const p = clean(v, 300);
  if (!p || !p.startsWith('/') || p.startsWith('//')) return null;
  return p.split(/[?#]/)[0] || '/';
}

function when(v: unknown, now: Date): string | null {
  const s = clean(v, 40);
  if (!s) return null;
  const t = Date.parse(s);
  if (Number.isNaN(t)) return null;
  // A browser clock may be off; a touch from the future or over a year ago is noise.
  if (t > now.getTime() + 86_400_000 || t < now.getTime() - 400 * 86_400_000)
    return null;
  return new Date(t).toISOString();
}

/**
 * One rule for naming traffic: UTM parameters win; otherwise the referrer
 * says search (organic), social or referral; no outside referrer is direct.
 * Our own site as referrer counts as direct.
 */
export function normalizeTouch(
  raw: RawTouch,
  ownHost: string | null,
  now = new Date(),
): Touch {
  const ref = referrerHost(raw.referrer);
  const host = ref && ref !== ownHost ? ref : null;
  const base = {
    campaign: clean(raw.campaign),
    content: clean(raw.content),
    term: clean(raw.term),
    referrerHost: host,
    landingPath: landingPath(raw.landingPath),
    at: when(raw.at, now),
  };
  const source = clean(raw.source)?.toLowerCase();
  if (source)
    return {
      ...base,
      source,
      medium: clean(raw.medium)?.toLowerCase() ?? '(not set)',
    };
  if (host) {
    const search = SEARCH.find(([, re]) => re.test(host));
    if (search) return { ...base, source: search[0], medium: 'organic' };
    const social = SOCIAL.find(([, re]) => re.test(host));
    if (social) return { ...base, source: social[0], medium: 'social' };
    return { ...base, source: host, medium: 'referral' };
  }
  return { ...base, source: DIRECT, medium: '(none)' };
}

/** First and last touch; either stands in for the other when missing. */
export function attributionOf(
  first: RawTouch | undefined,
  last: RawTouch | undefined,
  ownHost: string | null,
  now = new Date(),
): { first: Touch; last: Touch } | null {
  const f = first ? normalizeTouch(first, ownHost, now) : null;
  const l = last ? normalizeTouch(last, ownHost, now) : null;
  if (!f && !l) return null;
  return { first: f ?? l!, last: l ?? f! };
}

const ID = /^[0-9a-f]{32}$/;

/**
 * A browser's random id as stored: a keyed hash, so the table alone cannot be
 * matched back to a device. The key is derived for this purpose only.
 */
export function anonymousKey(secret: string, id: unknown): string | null {
  if (typeof id !== 'string' || !ID.test(id) || !secret) return null;
  const key = createHmac('sha256', secret)
    .update('nasch:analytics:v1')
    .digest();
  return createHmac('sha256', key).update(id).digest('hex').slice(0, 32);
}

const BOT =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|curl|wget|python-requests|axios|node-fetch/i;

/** Crawlers and scripts are not visitors. */
export const isBot = (userAgent: string | undefined) =>
  !userAgent || BOT.test(userAgent);
