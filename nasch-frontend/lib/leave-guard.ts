/**
 * Which link clicks leave a page with unsaved changes. Pure, so the hook in
 * `useLeaveGuard` stays a thin shell and this is tested on its own.
 */

export interface ClickLike {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

export interface AnchorLike {
  href: string;
  target: string;
  hasAttribute(name: string): boolean;
}

/**
 * The in-app address a click would open in this tab, or null when the click
 * does not leave the page this way: a new tab or window, a download, another
 * site (the browser's own "leave site?" covers those), or a jump within it.
 */
export function leavingHref(
  e: ClickLike,
  a: AnchorLike,
  here: { origin: string; pathname: string; search: string },
): string | null {
  if (e.defaultPrevented || e.button !== 0) return null;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  if ((a.target && a.target !== "_self") || a.hasAttribute("download"))
    return null;
  let url: URL;
  try {
    url = new URL(a.href, here.origin);
  } catch {
    return null;
  }
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export const LEAVE_MESSAGE = {
  title: "Leave without saving?",
  body: "Your changes on this page have not been saved. If you leave now, they are lost.",
  confirmLabel: "Leave without saving",
  cancelLabel: "Stay on this page",
  tone: "danger" as const,
};
