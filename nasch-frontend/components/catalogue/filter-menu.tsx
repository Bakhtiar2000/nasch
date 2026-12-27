"use client";

import { useEffect } from "react";

/**
 * Makes the shop toolbar's dropdowns (`<details data-menu>`) behave like
 * menus: one open at a time, closed by a click elsewhere, by Escape and once a
 * choice is made. Without JavaScript they still open and close by click.
 */
export function MenuCloser() {
  useEffect(() => {
    const menus = () =>
      document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]");
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element;
      for (const m of menus()) {
        const inside = m.contains(target);
        // A link inside the panel is a choice: close as the page updates.
        if (
          !inside ||
          target.closest("[data-menu-backdrop]") ||
          (target.closest("a") && !target.closest("summary"))
        )
          m.open = false;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      for (const m of menus()) {
        m.open = false;
        m.querySelector("summary")?.focus();
      }
    };
    // Opening one closes the others.
    const onToggle = (e: Event) => {
      const el = e.target as HTMLDetailsElement;
      if (!el.matches?.("details[data-menu]") || !el.open) return;
      for (const m of menus()) if (m !== el) m.open = false;
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    document.addEventListener("toggle", onToggle, true);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("toggle", onToggle, true);
    };
  }, []);
  return null;
}
