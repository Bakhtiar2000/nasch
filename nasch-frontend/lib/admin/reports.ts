/** Reporting days are Dhaka days (UTC+6, no DST). */
const DHAKA_MS = 6 * 3_600_000;

export const dhakaToday = (now = new Date()) =>
  new Date(now.getTime() + DHAKA_MS).toISOString().slice(0, 10);

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const PRESETS = {
  today: "Today",
  yesterday: "Yesterday",
  last7: "Last 7 days",
  last30: "Last 30 days",
  thisMonth: "This month",
  lastMonth: "Last month",
} as const;
export type Preset = keyof typeof PRESETS;

/** Both ends included, in Dhaka days. */
export function presetRange(p: Preset, now = new Date()) {
  const t = dhakaToday(now);
  switch (p) {
    case "today":
      return { from: t, to: t };
    case "yesterday":
      return { from: addDays(t, -1), to: addDays(t, -1) };
    case "last7":
      return { from: addDays(t, -6), to: t };
    case "last30":
      return { from: addDays(t, -29), to: t };
    case "thisMonth":
      return { from: `${t.slice(0, 8)}01`, to: t };
    case "lastMonth": {
      const end = addDays(`${t.slice(0, 8)}01`, -1);
      return { from: `${end.slice(0, 8)}01`, to: end };
    }
  }
}

/**
 * Round axis ticks covering [min, max] (always including 0): the smallest
 * step of 1, 2 or 5 × 10ⁿ that needs at most `count + 1` intervals. Counts
 * (`integer`) never step by less than 1.
 */
export function niceTicks(
  min: number,
  max: number,
  count = 4,
  integer = false,
): number[] {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  if (hi === lo) return [0, 1];
  const span = hi - lo;
  const pow = 10 ** Math.floor(Math.log10(span / count));
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10]
    .map((m) => m * pow * 10)
    .concat([pow, 2 * pow, 5 * pow])
    .sort((a, b) => a - b)
    .find((s) => (!integer || s >= 1) && span / s <= count + 1)!;
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = start; v < hi + step / 2; v += step)
    ticks.push(Math.round(v * 1e6) / 1e6);
  if (ticks[ticks.length - 1] < hi) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/** Axis labels: in full under 10,000, compact from there (10K, 1.2M). */
export function axisLabel(v: number, top: number): string {
  if (Math.abs(top) < 10_000 || v === 0) return v.toLocaleString("en-US");
  if (Math.abs(v) >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
  return `${+(v / 1000).toFixed(1)}K`;
}

/** "1 Mar" from a Dhaka day. */
export function shortDay(day: string): string {
  const m = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${Number(day.slice(8, 10))} ${m[Number(day.slice(5, 7)) - 1]}`;
}

export interface ReportFilter {
  from: string;
  to: string;
  source?: string;
  campaign?: string;
}

export function reportParams(f: ReportFilter) {
  const p: Record<string, string> = { from: f.from, to: f.to };
  if (f.source) p.source = f.source;
  if (f.campaign) p.campaign = f.campaign;
  return p;
}
