/**
 * Short notices after an action ("Saved", "3 reviews approved"), shown by
 * `<Toaster />` in the root layout, so the shop and the console share them.
 * Every API change makes one with the API's message (D-110, `notices.ts`).
 * One small store outside React, so any handler can call `toast()` without a
 * provider. Success fades on its own; a problem that belongs to a field
 * stays next to that field instead.
 */

export type ToastTone = "success" | "error";

export interface ToastAction {
  /** "Undo": the notice's one button, for a change that can be taken back. */
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
  action?: ToastAction;
}

/** How long a notice stays: long enough to read twice. */
export const TOAST_MS: Record<ToastTone, number> = {
  success: 4000,
  error: 8000,
};
/** A notice with Undo stays longer, so there is time to reach the button. */
export const ACTION_MS = 10000;
const MAX = 3;

let items: readonly Toast[] = [];
let next = 1;
const subscribers = new Set<() => void>();
const emit = () => subscribers.forEach((fn) => fn());

export function toast(
  text: string,
  tone: ToastTone = "success",
  action?: ToastAction,
): number {
  // Notices belong to one person's browser: never kept on the server.
  if (typeof window === "undefined") return 0;
  const id = next++;
  // The same notice again (three taps on "+") replaces the one showing and
  // starts its time again, rather than stacking copies.
  const same = (x: Toast) => x.text === text && x.tone === tone && !x.action;
  const kept = action ? items : items.filter((x) => !same(x));
  items = [...kept, { id, text, tone, action }].slice(-MAX);
  emit();
  window.setTimeout(
    () => dismissToast(id),
    action ? ACTION_MS : TOAST_MS[tone],
  );
  return id;
}

export function dismissToast(id: number) {
  if (!items.some((t) => t.id === id)) return;
  items = items.filter((t) => t.id !== id);
  emit();
}

export function subscribeToasts(fn: () => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

export const getToasts = () => items;
const NONE: readonly Toast[] = [];
export const getServerToasts = () => NONE;
