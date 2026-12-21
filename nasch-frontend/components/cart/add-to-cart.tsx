"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useLocale } from "@/components/locale-provider";
import { WithStore } from "@/components/store-provider";
import { localePath } from "@/lib/i18n";
import { apiMessage } from "@/lib/store/base-api";
import { useAddToCartMutation } from "@/lib/store/shop-api";

function Inner({
  variantId,
  available,
  max,
}: {
  variantId: string;
  available: boolean;
  max: number;
}) {
  const { t, locale } = useLocale();
  const [qty, setQty] = useState(1);
  const [add, { isLoading }] = useAddToCartMutation();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const submit = async () => {
    setMessage(null);
    try {
      const cart = await add({
        variantId,
        quantity: qty,
        lang: locale,
      }).unwrap();
      setMessage({
        ok: true,
        text: cart.adjusted ? t.cart.adjusted : t.cart.added,
      });
    } catch (e) {
      setMessage({ ok: false, text: apiMessage(e, t.errors.generic) });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <label className="text-sm font-medium">
          <span className="mb-1 block">{t.cart.quantity}</span>
          <Select
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
            className="w-24"
            disabled={!available}
          >
            {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
        <Button
          type="button"
          onClick={submit}
          disabled={!available || isLoading}
          className="flex-1"
        >
          {isLoading ? t.cart.adding : t.cart.add}
        </Button>
      </div>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-sm" : "text-sm text-burgundy"}
        >
          {message.text}{" "}
          {message.ok ? (
            <Link
              href={localePath(locale, "/cart")}
              className="font-medium text-burgundy underline"
            >
              {t.cart.viewBasket}
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** Quantity + add button. Lives in its own store island so the page stays static. */
export function AddToCart(props: {
  variantId: string;
  available: boolean;
  max: number;
}) {
  return (
    <WithStore>
      <Inner {...props} />
    </WithStore>
  );
}
