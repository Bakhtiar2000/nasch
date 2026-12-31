/**
 * Shop opening hours as staff type them (D-87): groups of days and a time,
 * comma-separated, in schema.org's short form, e.g.
 * `Sa-Th 10:00-21:00, Fr 15:00-21:00`. A day range may wrap the week (Sa-Th).
 * Times are 24-hour, a closing time of 24:00 means midnight; a shop that
 * closes after midnight writes two groups. The storefront parses the same
 * text (lib/opening-hours.ts) for the page and the structured data.
 */
export const DAY_CODES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

const GROUP =
  /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))? ([01]\d|2[0-4]):([0-5]\d)-([01]\d|2[0-4]):([0-5]\d)$/;

const minutes = (h: string, m: string) => Number(h) * 60 + Number(m);

/** A sentence saying what is wrong with the text, or null when it reads. */
export function openingHoursProblem(text: string): string | null {
  const groups = text.split(',').map((g) => g.trim());
  if (groups.length > 7) return 'At most 7 groups of days';
  for (const g of groups) {
    const m = GROUP.exec(g);
    if (!m)
      return `"${g}" should look like "Sa-Th 10:00-21:00" (days Mo Tu We Th Fr Sa Su, 24-hour times)`;
    const opens = minutes(m[3], m[4]);
    const closes = minutes(m[5], m[6]);
    if (opens >= 24 * 60 || closes > 24 * 60)
      return `"${g}": times run from 00:00 to 24:00`;
    if (closes <= opens)
      return `"${g}": closing must be after opening (split a late night into two groups)`;
  }
  return null;
}
