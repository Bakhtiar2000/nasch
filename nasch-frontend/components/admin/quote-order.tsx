"use client";

import { OrderEntry } from "@/components/admin/order-entry";
import { apiMessage } from "@/lib/store/base-api";
import { useSalesQuoteQuery } from "@/lib/store/quote-api";
import { Loading } from "@/components/ui/loading";

/** The console order form, filled from an open quote (M-71, D-103). */
export function QuoteOrder({ id }: { id: string }) {
  const { data: q, isLoading, isError, error } = useSalesQuoteQuery(id);
  if (isLoading) return <Loading />;
  if (isError || !q)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Quote not found")}
      </p>
    );
  if (q.status !== "OPEN")
    return (
      <p role="alert" className="text-burgundy">
        Quote {q.ref} is {q.status.toLowerCase()}; it cannot be ordered.
      </p>
    );
  return <OrderEntry key={q.id} quote={q} />;
}
