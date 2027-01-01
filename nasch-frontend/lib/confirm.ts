/**
 * Asks before an action that cannot be taken back, in the console's own
 * dialog (`<ConfirmHost />`) instead of the browser's `confirm()`: it can say
 * what will happen, and the buttons say what they do.
 *
 *   if (!(await confirmAction({ title: "Delete the banner?", ... }))) return;
 */

export interface ConfirmRequest {
  title: string;
  /** What will happen, in a sentence or two. */
  body?: string;
  /** Names the action ("Delete", "Mark as shipped"), never just "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  /** "danger" for deleting, cancelling, rejecting. */
  tone?: "danger" | "default";
}

interface Pending extends ConfirmRequest {
  resolve: (ok: boolean) => void;
}

let pending: Pending | null = null;
const subscribers = new Set<() => void>();
const emit = () => subscribers.forEach((fn) => fn());

/** Resolves true only when the person chose the action. */
export function confirmAction(request: ConfirmRequest): Promise<boolean> {
  // A second question replaces the first, which counts as "no".
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...request, resolve };
    emit();
  });
}

/** The host's answer; clears the question. */
export function answerConfirm(ok: boolean) {
  const p = pending;
  if (!p) return;
  pending = null;
  emit();
  p.resolve(ok);
}

export function subscribeConfirm(fn: () => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

export const getConfirm = (): ConfirmRequest | null => pending;
export const getServerConfirm = (): ConfirmRequest | null => null;
