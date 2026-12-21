/**
 * A guest's basket is found by a random 256-bit token the browser keeps.
 * It identifies a basket, nothing more: no personal data, no authority.
 * Signed-in customers are found by their account instead; the server merges a
 * guest basket on the first request that carries both, then tells us to drop it.
 */
const KEY = "nasch_cart";
const IDEM = "nasch_checkout_key";

const hex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

const store = (kind: "local" | "session") =>
  typeof window === "undefined"
    ? null
    : kind === "local"
      ? window.localStorage
      : window.sessionStorage;

export const getCartToken = (): string | null => {
  try {
    const t = store("local")?.getItem(KEY) ?? null;
    return t && /^[a-f0-9]{64}$/.test(t) ? t : null;
  } catch {
    return null;
  }
};

export const ensureCartToken = (): string => {
  const existing = getCartToken();
  if (existing) return existing;
  const t = hex(32);
  try {
    store("local")?.setItem(KEY, t);
  } catch {
    /* storage blocked: the basket lives for this page only */
  }
  return t;
};

export const clearCartToken = () => {
  try {
    store("local")?.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
};

/**
 * One key per checkout attempt, kept until the order is placed, so a retry
 * after a dropped connection returns the same order instead of making another.
 */
export const checkoutKey = (): string => {
  try {
    const s = store("session");
    const existing = s?.getItem(IDEM);
    if (existing) return existing;
    const k = hex(16);
    s?.setItem(IDEM, k);
    return k;
  } catch {
    return hex(16);
  }
};
export const finishCheckout = () => {
  try {
    store("session")?.removeItem(IDEM);
  } catch {
    /* nothing to clear */
  }
};

const LAST = "nasch_last_order";
export const rememberOrder = (o: { number: string; phone: string }) => {
  try {
    store("session")?.setItem(LAST, JSON.stringify(o));
  } catch {
    /* the confirmation page falls back to the lookup form */
  }
};
export const recallOrder = (): { number: string; phone: string } | null => {
  try {
    const v = store("session")?.getItem(LAST);
    return v ? (JSON.parse(v) as { number: string; phone: string }) : null;
  } catch {
    return null;
  }
};

/** For `useSyncExternalStore`: the raw string, so the snapshot is stable. */
export const recallOrderRaw = (): string | null => {
  try {
    return store("session")?.getItem(LAST) ?? null;
  } catch {
    return null;
  }
};
