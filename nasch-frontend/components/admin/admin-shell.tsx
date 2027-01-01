"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { ConfirmHost } from "@/components/ui/confirm-dialog";
import {
  groupOf,
  isHere,
  navBadges,
  navGroups,
  visibleNav,
} from "@/lib/admin/console-nav";
import { t } from "@/lib/messages";
import {
  SUMMARY_POLL_MS,
  useConsoleSummaryQuery,
} from "@/lib/store/console-api";
import { useAppSelector } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/site.config";

const STORE_KEY = "nasch.console.openGroups";

const readOpen = (): Record<string, boolean> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
};

function Count({ n, label }: { n: number; label: string }) {
  return (
    <span
      aria-label={label}
      className="ms-auto min-w-6 rounded-full bg-caramel px-1.5 text-center text-xs font-semibold leading-5 text-cocoa tabular-nums"
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

/**
 * The console frame (D-109): the grouped menu beside the page, with counts of
 * waiting work, and the notices and confirmation dialog every screen uses.
 * The group holding the open page is always expanded; the others remember
 * whether they were left open. On a phone the menu folds behind one button.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAppSelector((s) => s.auth.user);
  const navRef = useRef<HTMLElement>(null);
  const listId = useId();

  const groups = useMemo(
    () =>
      visibleNav(
        navGroups({ categories: !!siteConfig.catalogue.categories }),
        user,
      ),
    [user],
  );
  const current = groupOf(groups, pathname);
  const { data: summary } = useConsoleSummaryQuery(undefined, {
    pollingInterval: SUMMARY_POLL_MS,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
    skip: !user,
  });
  const badges = navBadges(summary);

  const [open, setOpen] = useState<Record<string, boolean>>(readOpen);
  const [menuOpen, setMenuOpen] = useState(false);
  // A new page: fold the phone menu away, open the page's own group.
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    setMenuOpen(false);
  }
  const toggle = (id: string) => {
    const next = { ...open, [id]: !(open[id] ?? false) };
    setOpen(next);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the menu just forgets.
    }
  };

  // After a reload the menu starts at its top; bring the current page's link
  // into the menu's own view (never scrolling the page itself).
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !link || nav.scrollHeight <= nav.clientHeight) return;
    const top = link.offsetTop;
    if (
      top < nav.scrollTop ||
      top + link.offsetHeight > nav.scrollTop + nav.clientHeight
    )
      nav.scrollTop = top - nav.clientHeight / 2 + link.offsetHeight / 2;
  }, [pathname]);

  // The console's one `main` landmark (storefront pages render their own).
  if (pathname.endsWith("/accept-invite")) return <main>{children}</main>;

  const here = groups
    .flatMap((g) => g.links)
    .find((l) => isHere(l.href, pathname));

  return (
    <div className="grid gap-8 md:grid-cols-[14rem_1fr] print:block">
      {/* From md up the menu stays put below the sticky site header (4.5rem + 1rem)
          and scrolls on its own when it is taller than the window; its height
          leaves the layout's 2.5rem bottom padding, so it never gets pushed up. */}
      <nav
        ref={navRef}
        aria-label="Console"
        className="rounded-lg bg-cocoa p-2 text-ivory shadow-soft md:sticky md:top-[5.5rem] md:max-h-[calc(100dvh-8rem)] md:self-start md:overflow-y-auto md:overscroll-contain md:[scrollbar-color:var(--color-gold)_transparent] md:[scrollbar-width:thin] print:hidden"
      >
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls={listId}
          onClick={() => setMenuOpen((v) => !v)}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-gold md:hidden"
        >
          {menuOpen ? (
            <X className="size-4" aria-hidden />
          ) : (
            <Menu className="size-4" aria-hidden />
          )}
          <span>Menu</span>
          {here ? (
            <span className="truncate text-ivory/70">· {here.label}</span>
          ) : null}
        </button>
        <div
          id={listId}
          className={cn("space-y-1 md:block", menuOpen ? "block" : "hidden")}
        >
          {groups.map((g) => {
            const expanded =
              g.label === null || g.id === current || (open[g.id] ?? false);
            const waiting = g.links.reduce(
              (a, l) => a + (badges[l.href] ?? 0),
              0,
            );
            const links = (
              <ul className="space-y-0.5">
                {g.links.map((l) => {
                  const on = isHere(l.href, pathname);
                  const n = badges[l.href];
                  return (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors duration-200 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                          on
                            ? "bg-gold font-medium text-cocoa"
                            : "text-ivory hover:bg-ivory/5 hover:text-gold",
                        )}
                      >
                        <span className="truncate">{l.label}</span>
                        {n ? <Count n={n} label={`${n} waiting`} /> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            );
            if (g.label === null) return <div key={g.id}>{links}</div>;
            const panel = `${listId}-${g.id}`;
            return (
              <div key={g.id} className="border-t border-ivory/10 pt-1">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panel}
                  // The open page's group cannot be folded away from under it.
                  disabled={g.id === current}
                  onClick={() => toggle(g.id)}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gold/90 hover:text-gold focus-visible:outline-2 focus-visible:outline-gold disabled:cursor-default"
                >
                  <span>{g.label}</span>
                  {!expanded && waiting ? (
                    <Count n={waiting} label={`${waiting} waiting`} />
                  ) : null}
                  <ChevronDown
                    aria-hidden
                    className={cn(
                      "size-4 transition-transform duration-200",
                      !expanded && waiting ? "" : "ms-auto",
                      expanded ? "rotate-180" : "",
                      g.id === current ? "opacity-0" : "",
                    )}
                  />
                </button>
                <div id={panel} hidden={!expanded}>
                  {links}
                </div>
              </div>
            );
          })}
        </div>
      </nav>
      <main className="min-w-0">
        {user &&
        !user.twoFactorEnabled &&
        !pathname.startsWith("/admin/security") ? (
          <p className="mb-6 rounded-md bg-caramel/20 px-4 py-2 text-sm print:hidden">
            {t.twoFactor.nudge}{" "}
            <Link
              href="/admin/security"
              className="font-medium text-burgundy underline-offset-4 hover:underline"
            >
              {t.twoFactor.nudgeLink}
            </Link>
          </p>
        ) : null}
        {children}
      </main>
      <ConfirmHost />
    </div>
  );
}
