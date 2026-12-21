"use client";

import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { formatNumber } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import { useAppSelector } from "@/lib/store/hooks";
import { useCartQuery } from "@/lib/store/shop-api";

/** Header basket link with a live count. */
export function CartLink() {
  const { t, locale } = useLocale();
  const { user, status } = useAppSelector((s) => s.auth);
  const { data } = useCartQuery(
    { who: user?.id ?? "guest", lang: locale },
    { skip: status === "loading" },
  );
  const count = data?.itemCount ?? 0;
  return (
    <Link
      href={localePath(locale, "/cart")}
      className="relative inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-cocoa hover:bg-biscuit/30 focus-visible:outline-2 focus-visible:outline-burgundy"
    >
      {t.nav.cart}
      {count > 0 ? (
        <span
          className="ms-1.5 inline-flex min-w-5 justify-center rounded-full bg-burgundy px-1.5 text-xs text-ivory"
          aria-label={`${count} ${count === 1 ? t.cart.item : t.cart.items}`}
        >
          {formatNumber(count, locale)}
        </span>
      ) : null}
    </Link>
  );
}
