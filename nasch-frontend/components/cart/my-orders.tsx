"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { useAppSelector } from "@/lib/store/hooks";
import { useMyOrdersQuery } from "@/lib/store/shop-api";
import { t } from "@/lib/messages";
import { Loading } from "@/components/ui/loading";
import { apiMessage } from "@/lib/store/base-api";

export function MyOrders() {
  const { user, status } = useAppSelector((s) => s.auth);
  const { data, isLoading, isError, error } = useMyOrdersQuery(undefined, {
    skip: !user,
  });
  const statuses = t.order.statuses as Record<string, string>;

  if (status === "loading" || isLoading) return <Loading />;
  if (!user)
    return (
      <Button asChild>
        <Link href={`/login?next=${encodeURIComponent("/account/orders")}`}>
          {t.nav.signIn}
        </Link>
      </Button>
    );
  // A failed load is said as such, never as "no orders" (D-110).
  if (isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, t.errors.generic)}
      </p>
    );
  if (!data?.length) return <p>{t.order.noOrders}</p>;
  return (
    <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory">
      {data.map((o) => (
        <li
          key={o.id}
          className="flex flex-wrap items-center justify-between gap-3 p-4"
        >
          <div>
            <Link
              href={`/order/${o.orderNumber}`}
              className="font-medium text-burgundy underline"
            >
              {o.orderNumber}
            </Link>
            <p className="text-sm text-cocoa/70">
              {new Date(o.placedAt).toLocaleDateString("en-GB", {
                dateStyle: "medium",
                timeZone: "Asia/Dhaka",
              })}
              {" · "}
              {statuses[o.status] ?? o.status}
            </p>
          </div>
          <p className="font-medium">{formatMoney(o.total)}</p>
        </li>
      ))}
    </ul>
  );
}
