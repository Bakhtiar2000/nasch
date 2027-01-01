import { toast, type ToastAction } from "../toast";

/** What the API's bulk routes answer (`src/utils/bulk.ts`): one result per item. */
export interface BulkResult {
  updated: number;
  failed: number;
  results: { id: string; ok: boolean; message?: string }[];
}

/**
 * The notice for a bulk change (D-110): the API's counted message ("2 reviews
 * published. 1 not changed: Already decided"), shown as a problem when any
 * item was left alone. Those stay ticked, so staff see which.
 */
export function bulkNotice(
  r: BulkResult & { message: string | null },
  action?: ToastAction,
) {
  toast(
    r.message ?? `${count(r.updated, "item")} changed`,
    r.failed ? "error" : "success",
    action,
  );
}

/** The ids still ticked after a bulk change: those it left alone. */
export const stillPicked = (r: BulkResult) =>
  r.results.filter((x) => !x.ok).map((x) => x.id);

/** "1 review" / "3 reviews". */
export const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** The ids ticked on this page, toggled one at a time or all together. */
export function toggleId(picked: readonly string[], id: string): string[] {
  return picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
}

export function toggleAll(
  picked: readonly string[],
  pageIds: readonly string[],
): string[] {
  const all = pageIds.length > 0 && pageIds.every((id) => picked.includes(id));
  return all
    ? picked.filter((id) => !pageIds.includes(id))
    : [...new Set([...picked, ...pageIds])];
}
