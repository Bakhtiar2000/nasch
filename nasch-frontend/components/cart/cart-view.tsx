"use client";

import Link from "next/link";
import { useState } from "react";
import { CartLine } from "@/components/cart/cart-line";
import { Mascot } from "@/components/delight/mascot";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useCartQuery,
  useRemoveFromCartMutation,
  useSetQuantityMutation,
} from "@/lib/store/shop-api";
import { t } from "@/lib/messages";

export function CartView() {
  const { user, status } = useAppSelector((s) => s.auth);
  const {
    data: cart,
    isLoading,
    isError,
    error,
  } = useCartQuery(
    { who: user?.id ?? "guest" },
    { skip: status === "loading" },
  );
  const [setQty] = useSetQuantityMutation();
  const [remove] = useRemoveFromCartMutation();
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading || status === "loading")
    return <p role="status">{t.common.loading}</p>;
  if (isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, t.errors.generic)}
      </p>
    );
  if (!cart || cart.lines.length === 0)
    return (
      <div className="flex flex-col items-center gap-5 rounded-3xl border border-dashed border-biscuit px-6 py-12 text-center">
        <Mascot
          mood="curious"
          size={110}
          say={t.delight.mascotEmpty}
          sayAt="top"
          className="mascot-enter mt-14"
        />
        <p className="font-display text-2xl font-semibold">{t.cart.empty}</p>
        <Button asChild>
          <Link href="/shop">{t.cart.keepShopping}</Link>
        </Button>
      </div>
    );

  const update = async (variantId: string, quantity: number) => {
    setMessage(null);
    try {
      await setQty({ variantId, quantity }).unwrap();
    } catch (e) {
      setMessage(apiMessage(e, t.errors.generic));
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <ul className="divide-y divide-biscuit">
        {cart.lines.map((l) => (
          <CartLine
            key={l.variantId}
            line={l}
            onQuantity={update}
            onRemove={(line) =>
              remove({ variantId: line.variantId, productId: line.productId })
            }
          />
        ))}
      </ul>

      {/* Pinned to the bottom of a phone's screen while a long basket scrolls
          past (sticky, so it settles in place under the last line); beside
          the lines, pinned under the header, on a wide screen. */}
      <aside className="sticky bottom-3 z-20 h-fit space-y-4 rounded-3xl border border-biscuit/60 bg-ivory/95 p-5 shadow-lift backdrop-blur lg:top-28 lg:bottom-auto lg:shadow-soft">
        <p className="flex justify-between font-medium">
          <span>{t.cart.subtotal}</span>
          <span>{formatMoney(cart.subtotal)}</span>
        </p>
        <p className="text-sm text-cocoa/70">{t.cart.deliveryAtCheckout}</p>
        {message ? (
          <p role="alert" className="text-sm text-burgundy">
            {message}
          </p>
        ) : null}
        {cart.canCheckout ? (
          <Button asChild className="w-full">
            <Link href="/checkout">{t.cart.checkout}</Link>
          </Button>
        ) : (
          <>
            <Button disabled className="w-full">
              {t.cart.checkout}
            </Button>
            <p role="status" className="text-sm text-burgundy">
              {t.cart.reviewFirst}
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
