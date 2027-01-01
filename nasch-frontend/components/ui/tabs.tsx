"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { pickTab, stepTab, tabHref } from "@/lib/tabs";

export interface TabItem {
  /** Stable and URL-safe: it is what `?tab=` holds. */
  id: string;
  label: ReactNode;
  content: ReactNode;
}

/**
 * A tab set (WAI-ARIA tabs: arrow keys, Home and End move and open).
 *
 * The open tab is kept in the address (`?tab=`, absent for the first tab), so
 * a refresh or a shared link opens the same one; it is replaced, not pushed,
 * so Back still leaves the page. A panel mounts the first time it is opened
 * and then stays mounted, hidden: whatever was typed in it survives switching
 * tabs, and a panel nobody opens never loads its data.
 */
export function Tabs({
  tabs,
  label,
  param = "tab",
  className,
}: {
  tabs: TabItem[];
  /** Names the tab list for screen readers ("Settings sections"). */
  label: string;
  param?: string;
  className?: string;
}) {
  const base = useId();
  const ids = tabs.map((t) => t.id);
  const fromUrl = useSearchParams().get(param);

  // Follow the address when it changes from outside (a link to ?tab=…).
  const [seenUrl, setSeenUrl] = useState(fromUrl);
  const [chosen, setChosen] = useState(fromUrl);
  if (fromUrl !== seenUrl) {
    setSeenUrl(fromUrl);
    setChosen(fromUrl);
  }
  const current = pickTab(ids, chosen);

  const [opened, setOpened] = useState<ReadonlySet<string>>(
    () => new Set(current ? [current] : []),
  );
  if (current && !opened.has(current)) setOpened(new Set(opened).add(current));

  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const open = (id: string, focus = false) => {
    setChosen(id);
    window.history.replaceState(
      window.history.state,
      "",
      tabHref(window.location, param, id, ids[0]),
    );
    if (focus) buttons.current.get(id)?.focus();
  };

  return (
    <div className={cn("space-y-6", className)}>
      <div
        role="tablist"
        aria-label={label}
        className="flex flex-wrap gap-2"
        onKeyDown={(e) => {
          if (!current) return;
          const next = stepTab(ids, current, e.key);
          if (!next) return;
          e.preventDefault();
          open(next, true);
        }}
      >
        {tabs.map((t) => {
          const on = t.id === current;
          return (
            <button
              key={t.id}
              ref={(el) => {
                if (el) buttons.current.set(t.id, el);
                else buttons.current.delete(t.id);
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => open(t.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-300 ease-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy",
                on
                  ? "bg-cocoa text-cream"
                  : "border border-biscuit text-cocoa hover:bg-biscuit/30",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-panel-${t.id}`}
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== current}
        >
          {opened.has(t.id) ? t.content : null}
        </div>
      ))}
    </div>
  );
}
