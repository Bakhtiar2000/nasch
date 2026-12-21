"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { formatMoney } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import type { ProductCard } from "@/lib/catalogue/types";

/** Header search with live suggestions. Enter goes to the full results page. */
export function SearchBox() {
  const { locale, t } = useLocale();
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
          `/backend/search/suggest?q=${encodeURIComponent(term)}&lang=${locale}`,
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
  }, [q, locale]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={box} className="relative w-full max-w-sm">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const term = q.trim();
          if (term) {
            setOpen(false);
            router.push(
              `${localePath(locale, "/search")}?q=${encodeURIComponent(term)}`,
            );
          }
        }}
      >
        <input
          type="search"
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
          className="h-10 w-full rounded-full border border-biscuit bg-ivory px-4 text-sm placeholder:text-cocoa/50 focus-visible:outline-2 focus-visible:outline-burgundy"
        />
      </form>
      {open && q.trim().length >= 2 && items.length > 0 ? (
        <ul
          id={listId}
          className="absolute left-0 right-0 top-12 z-30 overflow-hidden rounded-lg border border-biscuit bg-ivory shadow-lg"
        >
          {items.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm hover:bg-biscuit/30"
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
                  router.push(localePath(locale, `/product/${p.slug}`));
                }}
              >
                <span className="truncate">{p.name}</span>
                <span className="text-cocoa/70">
                  {formatMoney(p.price, locale)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
