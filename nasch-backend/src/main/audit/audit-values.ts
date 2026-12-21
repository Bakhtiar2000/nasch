/**
 * What may go into an audit entry's `oldValues` / `newValues` (Module 19).
 *
 * Callers choose the fields they record — an entry names the columns that
 * changed, never a whole row — and this is the second line: anything whose
 * key looks like a credential is dropped however it got there, because the
 * log is read by every admin, kept for a year and cannot be edited. A
 * password that reaches it stays there.
 */

/** Keys never written, at any depth. Matched case-insensitively. */
const SECRET_KEY =
  /pass(word|wd)?|secret|token|hash|cvv|private|credential|api_?key|authorization|cookie|^otp|otp$/i;

/** What a dropped value is shown as, so the entry still says it changed. */
export const SECRET_PLACEHOLDER = '[secret]';

/** A JSON value bigger than this is cut, so one entry cannot fill a page. */
const MAX_JSON_LENGTH = 8_000;
const MAX_STRING_LENGTH = 1_000;
const MAX_DEPTH = 5;

export const isSecretKey = (key: string) => SECRET_KEY.test(key);

/**
 * A copy of `value` safe to store: secret-looking keys replaced by
 * `[secret]`, Dates as ISO strings, Decimals and other objects with a
 * `toString` of their own as that string, long strings cut, deep nesting and
 * functions dropped.
 */
export function scrubAuditValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…`
      : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'function' || typeof value === 'symbol') return null;
  if (depth >= MAX_DEPTH) return '[…]';
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => scrubAuditValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    // Prisma.Decimal and friends: a class whose own string form is the value.
    const proto = Object.getPrototypeOf(value) as object | null;
    if (proto && proto !== Object.prototype && hasOwnToString(value)) {
      return (value as { toString(): string }).toString();
    }
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (item === undefined) continue;
      out[key] = isSecretKey(key)
        ? SECRET_PLACEHOLDER
        : scrubAuditValue(item, depth + 1);
    }
    return out;
  }
  return null;
}

const hasOwnToString = (value: object) =>
  typeof (value as { toString?: unknown }).toString === 'function' &&
  (value as { toString: () => string }).toString !== Object.prototype.toString;

/**
 * `scrubAuditValue` for a record about to be stored, or null when there is
 * nothing to store. Too large to keep whole, it becomes a note saying so — a
 * truncated JSON document is not JSON.
 */
export function auditJson(
  value: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!value) return null;
  const scrubbed = scrubAuditValue(value) as Record<string, unknown>;
  if (Object.keys(scrubbed).length === 0) return null;
  const length = JSON.stringify(scrubbed).length;
  if (length > MAX_JSON_LENGTH) {
    return { truncated: true, fields: Object.keys(scrubbed).slice(0, 50) };
  }
  return scrubbed;
}

/**
 * The fields of `after` that differ from `before`, as a pair of records
 * holding only those fields. Values are compared by their stored form, so a
 * Decimal 10 and a Decimal 10.00 are the same price. `keys` limits the
 * comparison to the fields worth recording.
 */
export function changedFields(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown>,
  keys: readonly string[] = Object.keys(after),
): { oldValues: Record<string, unknown>; newValues: Record<string, unknown> } {
  const oldValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};
  for (const key of keys) {
    if (!(key in after) || after[key] === undefined) continue;
    const was = before?.[key] ?? null;
    const now = after[key] ?? null;
    if (comparable(was) === comparable(now)) continue;
    oldValues[key] = was;
    newValues[key] = now;
  }
  return { oldValues, newValues };
}

const comparable = (value: unknown): string => {
  if (value === null || value === undefined) return 'null';
  const scrubbed = scrubAuditValue(value);
  if (typeof scrubbed === 'string' && /^-?\d+(\.\d+)?$/.test(scrubbed)) {
    return String(Number(scrubbed));
  }
  if (typeof scrubbed === 'number') return String(scrubbed);
  return JSON.stringify(scrubbed);
};
