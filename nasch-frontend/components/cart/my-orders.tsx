"use client";

import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import { useAppSelector } from "@/lib/store/hooks";
import { useMyOrdersQuery } from "@/lib/store/shop-api";

export function MyOrders() {
  const { t, locale } = useLocale();
  const { user, status } = useAppSelector((s) => s.auth);
  const { data, isLoading } = useMyOrdersQuery(undefined, { skip: !user });
  const statuses = t.order.statuses as Record<string, string>;

  if (status === "loading" || isLoading)
    return <p role="status">{t.common.loading}</p>;
  if (!user)
    return (
      <Button asChild>
        <Link
          href={`${localePath(locale, "/login")}?next=${encodeURIComponent(localePath(locale, "/account/orders"))}`}
        >
          {t.nav.signIn}
        </Link>
      </Button>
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
              href={localePath(locale, `/order/${o.orderNumber}`)}
              className="font-medium text-burgundy underline"
            >
              {o.orderNumber}
            </Link>
            <p className="text-sm text-cocoa/70">
              {new Date(o.placedAt).toLocaleDateString(
                locale === "bn" ? "bn-BD" : "en-GB",
                { dateStyle: "medium", timeZone: "Asia/Dhaka" },
              )}
              {" · "}
              {statuses[o.status] ?? o.status}
            </p>
          </div>
          <p className="font-medium">{formatMoney(o.total, locale)}</p>
        </li>
      ))}
    </ul>
  );
}
