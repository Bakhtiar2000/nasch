"use client";

import Link from "next/link";
import { ProductCard } from "@/components/catalogue/product-card";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import { localePath } from "@/lib/i18n";
import { apiMessage } from "@/lib/store/base-api";
import {
  useSetSavedMutation,
  useWishlistQuery,
} from "@/lib/store/engagement-api";
import { useAppSelector } from "@/lib/store/hooks";

/** The signed-in customer's saved products that are still on sale. */
export function MyWishlist() {
  const { t, locale } = useLocale();
  const { user, status } = useAppSelector((s) => s.auth);
  const { data, isLoading, isError, error } = useWishlistQuery(locale, {
    skip: !user,
  });
  const [setSaved, state] = useSetSavedMutation();

  if (status === "loading" || isLoading)
    return <p role="status">{t.common.loading}</p>;
  if (!user)
    return (
      <Button asChild>
        <Link
          href={`${localePath(locale, "/login")}?next=${encodeURIComponent(localePath(locale, "/account/wishlist"))}`}
        >
          {t.nav.signIn}
        </Link>
      </Button>
    );
  if (isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, t.errors.generic)}
      </p>
    );
  if (!data?.length) return <p>{t.saved.empty}</p>;
  return (
    <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
      {data.map((p) => (
        <div key={p.id} className="space-y-2">
          <ul>
            <ProductCard p={p} locale={locale} t={t} />
          </ul>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={state.isLoading}
            onClick={() => void setSaved({ productId: p.id, saved: false })}
          >
            {t.saved.remove}
          </Button>
        </div>
      ))}
    </div>
  );
}
