/**
 * Coco's greetings (D-117): how often each kind was said, its button used and
 * Coco hushed. The hush rate is the "is he annoying?" number.
 */
export const COCO_EVENTS = [
  'coco_shown',
  'coco_clicked',
  'coco_hushed',
] as const;
export type CocoEvent = (typeof COCO_EVENTS)[number];

export interface CocoRow {
  stage: string | null;
  name: CocoEvent;
  count: number;
}

export interface CocoLine {
  stage: string;
  shown: number;
  clicked: number;
  hushed: number;
  /** Shares of `shown`, 0..1, or null when nothing was shown. */
  clickRate: number | null;
  hushRate: number | null;
}

export const COCO_DEFINITIONS = {
  shown: 'Times Coco said a greeting of this kind on the home page.',
  clicked:
    "Times its button was used (Track it, See basket…). Greetings without a button can't be clicked.",
  hushed:
    'Times a visitor chose "Shh, Coco" on it: he stays quiet for them for 30 days.',
};

const rate = (n: number, of: number) =>
  of ? Math.round((n / of) * 1000) / 1000 : null;

function line(
  stage: string,
  shown: number,
  clicked: number,
  hushed: number,
): CocoLine {
  return {
    stage,
    shown,
    clicked,
    hushed,
    clickRate: rate(clicked, shown),
    hushRate: rate(hushed, shown),
  };
}

/** Rows grouped by stage, most shown first, and the whole. */
export function rollUpCoco(rows: CocoRow[]) {
  const by = new Map<string, Record<CocoEvent, number>>();
  for (const r of rows) {
    const stage = r.stage || 'unknown';
    const t = by.get(stage) ?? {
      coco_shown: 0,
      coco_clicked: 0,
      coco_hushed: 0,
    };
    t[r.name] += r.count;
    by.set(stage, t);
  }
  const stages = [...by.entries()]
    .map(([stage, t]) =>
      line(stage, t.coco_shown, t.coco_clicked, t.coco_hushed),
    )
    .sort((a, b) => b.shown - a.shown || a.stage.localeCompare(b.stage));
  const sum = (k: 'shown' | 'clicked' | 'hushed') =>
    stages.reduce((n, s) => n + s[k], 0);
  return {
    total: line('all', sum('shown'), sum('clicked'), sum('hushed')),
    stages,
  };
}
