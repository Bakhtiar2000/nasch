/**
 * RFC 4180 CSV for spreadsheet exports. Cells that a spreadsheet would run as
 * a formula (= + - @, tab, CR) are prefixed with an apostrophe, so a customer
 * name can never become a formula on a staff laptop.
 */
const FORMULA = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (value instanceof Date) text = value.toISOString();
  else if (typeof value === 'string') text = value;
  else if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  )
    text = value.toString();
  else if (
    typeof value === 'object' &&
    'toString' in value &&
    typeof value.toString === 'function' &&
    value.toString !== Object.prototype.toString
  )
    text = (value as { toString(): string }).toString(); // Decimal
  else text = JSON.stringify(value);
  if (FORMULA.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(
  header: readonly string[],
  rows: readonly (readonly unknown[])[],
): string {
  // The BOM lets Excel read Bengali text as UTF-8.
  return (
    '\uFEFF' +
    [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') +
    '\r\n'
  );
}
