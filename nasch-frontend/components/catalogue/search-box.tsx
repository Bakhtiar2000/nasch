"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { formatMoney } from "@/lib/format";
import type { ProductCard } from "@/lib/catalogue/types";
import { t } from "@/lib/messages";

/** Header search with live suggestions. Enter goes to the full results page. */
export function SearchBox({
  autoFocus,
  onDone,
}: {
  autoFocus?: boolean;
  /** Called after the shopper goes to a result (the mobile header closes its search row). */
  onDone?: () => void;
} = {}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ProductCard[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/backend/search/suggest?q=${encodeURIComponent(term)}`,
          { signal: ctl.signal },
        );
        if (res.ok)
          setItems(((await res.json()) as { data: ProductCard[] }).data ?? []);
      } catch {
        /* a failed suggestion is not an error the shopper needs */
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={box} className="relative w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const term = q.trim();
          if (term) {
            setOpen(false);
            onDone?.();
            router.push(`/search?q=${encodeURIComponent(term)}`);
          }
        }}
      >
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-cocoa/50"
        />
        <input
          type="search"
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder={t.shop.searchPlaceholder}
          aria-label={t.shop.search}
          aria-controls={listId}
          autoComplete="off"
          className="h-11 w-full rounded-full border border-biscuit/70 bg-cream/60 ps-10 pe-4 text-base lg:h-10 lg:text-sm transition-colors placeholder:text-cocoa/50 hover:border-biscuit focus-visible:bg-ivory focus-visible:outline-2 focus-visible:outline-burgundy"
        />
      </form>
      {open && q.trim().length >= 2 && items.length > 0 ? (
        <ul
          id={listId}
          className="menu-panel absolute left-0 right-0 top-12 z-50 min-w-64 overflow-hidden rounded-2xl border border-biscuit/60 bg-ivory p-1.5 shadow-lift"
        >
          {items.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-biscuit/30"
                onClick={() => {
                  void fetch("/backend/search/click", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({
                      query: q.trim().toLowerCase(),
                      productId: p.id,
                    }),
                  }).catch(() => undefined);
                  setOpen(false);
                  onDone?.();
                  router.push(`/product/${p.slug}`);
                }}
              >
                <span className="truncate">{p.name}</span>
                <span className="text-cocoa/70">{formatMoney(p.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
