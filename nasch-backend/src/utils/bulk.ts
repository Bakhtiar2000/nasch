import { HttpException } from '@nestjs/common';

/** Most items one console request may change at once. */
export const BULK_MAX = 100;

export interface BulkResult {
  updated: number;
  failed: number;
  results: { id: string; ok: boolean; message?: string }[];
}

/**
 * Runs the one-item path for each id in turn, so every rule, audit entry and
 * notification of that path applies to each item, and reports what happened
 * to each. One failing item never stops the rest; duplicates run once.
 */
export async function eachId(
  ids: readonly string[],
  run: (id: string) => Promise<unknown>,
): Promise<BulkResult> {
  const results: BulkResult['results'] = [];
  for (const id of [...new Set(ids)]) {
    try {
      await run(id);
      results.push({ id, ok: true });
    } catch (e) {
      results.push({
        id,
        ok: false,
        message: e instanceof HttpException ? e.message : 'Could not update',
      });
    }
  }
  const updated = results.filter((r) => r.ok).length;
  return { updated, failed: results.length - updated, results };
}

/**
 * The notice for a bulk change (D-110), counted and with the first reason
 * something was left alone: "3 products archived",
 * "2 reviews published. 1 not changed: Already decided".
 */
export function bulkMessage(
  r: BulkResult,
  noun: readonly [one: string, many: string],
  done: string,
): string {
  const name = (n: number) => (n === 1 ? noun[0] : noun[1]);
  const head =
    r.updated === 0
      ? `No ${noun[1]} ${done}`
      : `${r.updated} ${name(r.updated)} ${done}`;
  if (r.failed === 0) return head;
  const reasons = [
    ...new Set(r.results.filter((x) => !x.ok).map((x) => x.message)),
  ].filter(Boolean);
  const why = reasons.length
    ? `: ${reasons[0]}${reasons.length > 1 ? ` (and ${reasons.length - 1} other reason${reasons.length > 2 ? 's' : ''})` : ''}`
    : '';
  return `${head}. ${r.failed} not changed${why}`;
}
