import type { WebVitalMetric, WebVitalRating } from 'src/generated/prisma';

/**
 * Real-visitor page speed (M-55, D-86). The browser reports a measure, a
 * value and the kind of page; the server keeps only route patterns from this
 * list and rates each value itself, against Google's published thresholds.
 */

/** Storefront page kinds. Anything else is stored as "other". */
export const VITAL_ROUTES = [
  '/',
  '/shop',
  '/search',
  '/collections',
  '/collection/[slug]',
  '/category/[slug]',
  '/product/[slug]',
  '/cart',
  '/checkout',
  '/order/[number]',
  '/track',
  '/blog',
  '/blog/[slug]',
  '/account',
  '/custom-orders',
  '/[page]',
  'other',
] as const;
export type VitalRoute = (typeof VITAL_ROUTES)[number];

const ROUTES = new Set<string>(VITAL_ROUTES);
export const vitalRoute = (route: string): VitalRoute =>
  ROUTES.has(route) ? (route as VitalRoute) : 'other';

/** [good up to, poor above] (web.dev/articles/vitals, 75th-percentile targets). */
export const THRESHOLDS: Record<WebVitalMetric, [number, number]> = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};

/** Values outside these are measurement noise or junk, not slow pages. */
const MAX: Record<WebVitalMetric, number> = {
  LCP: 120_000,
  INP: 60_000,
  CLS: 10,
  FCP: 120_000,
  TTFB: 120_000,
};

export const plausible = (metric: WebVitalMetric, value: number) =>
  Number.isFinite(value) && value >= 0 && value <= MAX[metric];

export function rate(metric: WebVitalMetric, value: number): WebVitalRating {
  const [good, poor] = THRESHOLDS[metric];
  if (value <= good) return 'GOOD';
  if (value <= poor) return 'NEEDS_IMPROVEMENT';
  return 'POOR';
}
