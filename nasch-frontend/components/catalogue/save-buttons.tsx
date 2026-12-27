"use client";

import Link from "next/link";
import { useState } from "react";
import { WithStore } from "@/components/store-provider";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics/client";
import { apiMessage } from "@/lib/store/base-api";
import {
  useSetSavedMutation,
  useSetStockAlertMutation,
  useStockAlertsQuery,
  useWishlistIdsQuery,
} from "@/lib/store/engagement-api";
import { useAppSelector } from "@/lib/store/hooks";
import { t } from "@/lib/messages";

function useSignInHref(slug: string) {
  return `/login?next=${encodeURIComponent(`/product/${slug}`)}`;
}

function Wishlist({ productId, slug }: { productId: string; slug: string }) {
  const { user, status } = useAppSelector((s) => s.auth);
  const ids = useWishlistIdsQuery(undefined, { skip: !user });
  const [setSaved, state] = useSetSavedMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const signIn = useSignInHref(slug);
  if (status === "loading") return null;
  if (!user)
    return (
      <Link href={signIn} className="text-sm text-burgundy underline">
        {t.saved.signInToSave}
      </Link>
    );
  const saved = ids.data?.includes(productId) ?? false;
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-pressed={saved}
        disabled={ids.isLoading || state.isLoading}
        onClick={async () => {
          setProblem(null);
          try {
            await setSaved({ productId, saved: !saved }).unwrap();
            if (!saved) track("add_to_wishlist", { productId });
          } catch (e) {
            setProblem(apiMessage(e, t.errors.generic));
          }
        }}
      >
        <span aria-hidden className={saved ? "text-burgundy" : ""}>
          {saved ? "♥" : "♡"}
        </span>
        {saved ? t.saved.saved : t.saved.save}
      </Button>
      {problem ? (
        <p role="alert" className="mt-1 text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** Heart toggle for a signed-in customer; a sign-in link otherwise. */
export function WishlistButton(props: { productId: string; slug: string }) {
  return (
    <WithStore>
      <Wishlist {...props} />
    </WithStore>
  );
}

function Notify({ variantId, slug }: { variantId: string; slug: string }) {
  const { user, status } = useAppSelector((s) => s.auth);
  const waiting = useStockAlertsQuery(undefined, { skip: !user });
  const [setAlert, state] = useSetStockAlertMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const signIn = useSignInHref(slug);
  if (status === "loading") return null;
  if (!user)
    return (
      <Link href={signIn} className="text-sm text-burgundy underline">
        {t.saved.signInToNotify}
      </Link>
    );
  const on = waiting.data?.includes(variantId) ?? false;
  return (
    <div className="space-y-1">
      {on ? (
        <p role="status" className="text-sm text-sage">
          {t.saved.notifying}
        </p>
      ) : null}
      <Button
        type="button"
        variant={on ? "ghost" : "outline"}
        size="sm"
        disabled={waiting.isLoading || state.isLoading}
        onClick={async () => {
          setProblem(null);
          try {
            await setAlert({ variantId, on: !on }).unwrap();
          } catch (e) {
            setProblem(apiMessage(e, t.errors.generic));
          }
        }}
      >
        {on ? t.saved.stopNotify : t.saved.notify}
      </Button>
      {problem ? (
        <p role="alert" className="text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** "Tell me when it is back" for a sold-out variant. Sent once, by the backend. */
export function BackInStockButton(props: { variantId: string; slug: string }) {
  return (
    <WithStore>
      <Notify {...props} />
    </WithStore>
  );
}
