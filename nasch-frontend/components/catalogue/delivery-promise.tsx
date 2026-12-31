"use client";

import { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import { WithStore } from "@/components/store-provider";
import { promiseLines } from "@/lib/delivery-promise";
import { useDeliveryPromiseQuery } from "@/lib/store/delivery-api";

/** A clock that ticks each minute; 0 until mounted, so the server renders nothing. */
function useMinuteClock() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const every = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, []);
  return now;
}

function PromiseLine({ slug, variantId }: { slug: string; variantId: string }) {
  const now = useMinuteClock();
  const { data, refetch } = useDeliveryPromiseQuery(
    { slug, variantId },
    { refetchOnMountOrArgChange: 60 },
  );
  const orderBy = data && "orderBy" in data ? data.orderBy : null;
  // When the cut-off passes, the promise moves a day: ask again.
  useEffect(() => {
    if (!orderBy) return;
    const ms = Date.parse(orderBy) - Date.now();
    if (ms <= 0) return;
    const at = setTimeout(() => void refetch(), ms + 1_000);
    return () => clearTimeout(at);
  }, [orderBy, refetch]);

  if (!data || !now) return null;
  const lines = promiseLines(data, now);
  if (!lines) return null;
  return (
    <div className="flex gap-3 rounded-2xl border border-biscuit/70 bg-ivory px-4 py-3 text-sm">
      <Truck aria-hidden className="mt-0.5 size-4 shrink-0 text-burgundy" />
      <div className="space-y-0.5">
        <p className="font-medium text-cocoa">{lines.main}</p>
        {lines.countdown ? (
          <p className="text-burgundy">{lines.countdown}</p>
        ) : null}
        {lines.detail ? <p className="text-cocoa/70">{lines.detail}</p> : null}
      </div>
    </div>
  );
}

/** When the chosen variant can reach the customer, from the checkout's own rules (D-101). */
export function DeliveryPromiseNote(props: {
  slug: string;
  variantId: string;
}) {
  return (
    <WithStore>
      <PromiseLine {...props} />
    </WithStore>
  );
}
