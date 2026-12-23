"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { ProductCard } from "@/components/catalogue/product-card";
import { useLocale } from "@/components/locale-provider";
import { WithStore } from "@/components/store-provider";
import { RECENT_KEY, parseRecent, remember } from "@/lib/recent";
import { useRecentProductsQuery } from "@/lib/store/engagement-api";

const readStored = () => {
  try {
    return localStorage.getItem(RECENT_KEY) ?? "";
  } catch {
    return "";
  }
};
// Same-tab writes need no re-render: the list is read once per visit.
const noSubscribe = () => () => {};

function Recent({ current }: { current: string }) {
  const { t, locale } = useLocale();
  // Nothing on the server: what this browser viewed is only known here.
  const raw = useSyncExternalStore(noSubscribe, readStored, () => "");
  const others = useMemo(
    () =>
      parseRecent(raw || null)
        .filter((s) => s !== current)
        .slice(0, 8),
    [raw, current],
  );

  // Record this visit. Storage can be unavailable (private mode): then
  // there is simply nothing to remember.
  useEffect(() => {
    try {
      localStorage.setItem(
        RECENT_KEY,
        JSON.stringify(remember(parseRecent(readStored() || null), current)),
      );
    } catch {
      /* nothing to remember */
    }
  }, [current]);

  const { data } = useRecentProductsQuery(
    { slugs: others, lang: locale },
    { skip: others.length === 0 },
  );
  if (!data?.length) return null;
  return (
    <section aria-labelledby="recent-title" className="mt-12">
      <h2
        id="recent-title"
        className="mb-4 font-display text-2xl font-semibold"
      >
        {t.saved.recent}
      </h2>
      <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">
        {data.slice(0, 4).map((p) => (
          <ProductCard key={p.id} p={p} locale={locale} t={t} />
        ))}
      </ul>
    </section>
  );
}

/** Products this browser looked at before, with today's prices. */
export function RecentlyViewed({ current }: { current: string }) {
  return (
    <WithStore>
      <Recent current={current} />
    </WithStore>
  );
}
