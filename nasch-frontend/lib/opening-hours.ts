/**
 * Shop opening hours as staff type them in the console (D-87), e.g.
 * `Sa-Th 10:00-21:00, Fr 15:00-21:00`. The API checks the same rule when
 * the setting is saved (src/main/setting/opening-hours.ts); a value that does
 * not read here is treated as unset rather than shown wrongly.
 */
export const DAY_CODES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export type DayCode = (typeof DAY_CODES)[number];

const DAY_NAMES: Record<DayCode, string> = {
  Mo: "Monday",
  Tu: "Tuesday",
  We: "Wednesday",
  Th: "Thursday",
  Fr: "Friday",
  Sa: "Saturday",
  Su: "Sunday",
};

export interface HoursGroup {
  days: DayCode[];
  /** The days as typed, first and last (equal for one day). */
  from: DayCode;
  to: DayCode;
  opens: string;
  closes: string;
}

const GROUP =
  /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))? ([01]\d|2[0-4]):([0-5]\d)-([01]\d|2[0-4]):([0-5]\d)$/;

/** The days from `from` to `to`, wrapping the week (Sa-Th is six days). */
function dayRange(from: DayCode, to: DayCode): DayCode[] {
  const start = DAY_CODES.indexOf(from);
  const length = ((DAY_CODES.indexOf(to) - start + 7) % 7) + 1;
  return Array.from({ length }, (_, i) => DAY_CODES[(start + i) % 7]);
}

/** The groups, or null when the text is empty or does not read. */
export function parseOpeningHours(
  text: string | null | undefined,
): HoursGroup[] | null {
  const value = text?.trim();
  if (!value) return null;
  const parts = value.split(",").map((g) => g.trim());
  if (parts.length > 7) return null;
  const groups: HoursGroup[] = [];
  for (const part of parts) {
    const m = GROUP.exec(part);
    if (!m) return null;
    const opens = Number(m[3]) * 60 + Number(m[4]);
    const closes = Number(m[5]) * 60 + Number(m[6]);
    if (opens >= 1440 || closes > 1440 || closes <= opens) return null;
    const from = m[1] as DayCode;
    const to = (m[2] ?? m[1]) as DayCode;
    groups.push({
      days: dayRange(from, to),
      from,
      to,
      opens: `${m[3]}:${m[4]}`,
      closes: `${m[5]}:${m[6]}`,
    });
  }
  return groups;
}

/** A sentence saying what is wrong, or null; for the console form. */
export function openingHoursProblem(text: string): string | null {
  return parseOpeningHours(text)
    ? null
    : 'Days and 24-hour times, like "Sa-Th 10:00-21:00, Fr 15:00-21:00" (closing after opening)';
}

/** "Saturday – Thursday" or "Friday", for the page. */
export const daysLabel = (g: HoursGroup) =>
  g.from === g.to
    ? DAY_NAMES[g.from]
    : `${DAY_NAMES[g.from]} – ${DAY_NAMES[g.to]}`;

/** schema.org OpeningHoursSpecification, one per group. 24:00 is written 23:59, as Google asks. */
export const openingHoursSpecification = (groups: HoursGroup[]) =>
  groups.map((g) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: g.days.map((d) => `https://schema.org/${DAY_NAMES[d]}`),
    opens: g.opens,
    closes: g.closes === "24:00" ? "23:59" : g.closes,
  }));
