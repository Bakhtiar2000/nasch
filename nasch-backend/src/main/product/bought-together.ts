/**
 * "Often bought together" (M-72, D-104): products that share orders with
 * this one. A pair counts only when at least `MIN_CUSTOMERS` different
 * customers (by phone) bought both, so a suggestion never reveals what one
 * person ordered, and a single big order cannot make one.
 */
export const TOGETHER_WINDOW_DAYS = 180;
export const MIN_CUSTOMERS = 3;
export const TOGETHER_LIMIT = 4;
export const TOGETHER_CACHE_MS = 30 * 60_000;
export const TOGETHER_CACHE_MAX = 2000;

/** A small time-limited cache: a product page is read far more than orders change. */
export class TtlCache<V> {
  private readonly map = new Map<string, { at: number; value: V }>();
  constructor(
    private readonly ttlMs: number,
    private readonly max: number,
  ) {}

  get(key: string, now = Date.now()): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (now - hit.at > this.ttlMs) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: V, now = Date.now()) {
    if (this.map.size >= this.max && !this.map.has(key)) {
      // A Map iterates in insertion order: the first key is the oldest.
      for (const oldest of this.map.keys()) {
        this.map.delete(oldest);
        break;
      }
    }
    this.map.set(key, { at: now, value });
  }
}
