"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { WithStore } from "@/components/store-provider";
import { truffleHop } from "@/components/delight/truffle-hop";
import { apiMessage } from "@/lib/store/base-api";
import { useAppDispatch } from "@/lib/store/hooks";
import { useAddToCartMutation } from "@/lib/store/shop-api";
import { basketOpened } from "@/lib/store/ui-slice";
import { t } from "@/lib/messages";

interface Props {
  variantId: string;
  available: boolean;
  max: number;
  /** Shown in the phone's sticky bar: the product and the chosen variant's price. */
  name?: string;
  price?: string;
}

function Inner({ variantId, available, max, name, price }: Props) {
  const [qty, setQty] = useState(1);
  const [add, { isLoading }] = useAddToCartMutation();
  const dispatch = useAppDispatch();
  const button = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  // On a phone the buy button scrolls away under the details and reviews:
  // once it has gone off the top, a bar at the bottom of the screen takes over.
  const [past, setPast] = useState(false);
  // A scroll check, not an IntersectionObserver: a fling (or a jump) from
  // below the row to above it never makes it "visible", so an observer
  // would not fire.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      setPast(el.getBoundingClientRect().bottom < 0);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const submit = async (from: HTMLElement | null) => {
    setMessage(null);
    try {
      const cart = await add({
        variantId,
        quantity: qty,
      }).unwrap();
      setMessage({
        ok: true,
        text: cart.adjusted ? t.cart.adjusted : t.cart.added,
      });
      truffleHop(from);
    } catch (e) {
      setMessage({ ok: false, text: apiMessage(e, t.errors.generic) });
    }
  };

  return (
    <div className="space-y-3">
      <div ref={row} className="flex items-end gap-3">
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
          ref={button}
          type="button"
          size="lg"
          onClick={() => submit(button.current)}
          disabled={!available || isLoading}
          className="flex-1"
        >
          {isLoading ? t.cart.adding : t.cart.add}
        </Button>
      </div>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={
            message.ok
              ? "animate-pop-in text-sm"
              : "animate-pop-in text-sm text-burgundy"
          }
        >
          {message.text}{" "}
          {message.ok ? (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => dispatch(basketOpened())}
              className="font-medium text-burgundy underline"
            >
              {t.cart.viewBasket}
            </button>
          ) : null}
        </p>
      ) : null}
      {past && available ? (
        <div className="sticky-buy fixed inset-x-0 bottom-0 z-30 animate-rise border-t border-biscuit/60 bg-ivory/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_30px_-20px_rgb(57_37_31/0.5)] backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              {message?.ok ? (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => dispatch(basketOpened())}
                  className="flex items-center gap-1.5 text-sm font-medium text-burgundy"
                >
                  <Check aria-hidden className="size-4" />
                  {t.cart.viewBasket}
                </button>
              ) : (
                <>
                  <p className="truncate text-sm text-cocoa/75">{name}</p>
                  <p className="font-display text-xl font-semibold leading-tight">
                    {price}
                    {qty > 1 ? (
                      <span className="ms-1.5 font-sans text-sm font-normal text-cocoa/70">
                        × {qty}
                      </span>
                    ) : null}
                  </p>
                </>
              )}
            </div>
            <Button
              ref={bar}
              type="button"
              size="lg"
              onClick={() => submit(bar.current)}
              disabled={isLoading}
              className="shrink-0 px-6"
            >
              {isLoading ? t.cart.adding : t.cart.add}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Quantity + add button. Lives in its own store island so the page stays static. */
export function AddToCart(props: Props) {
  return (
    <WithStore>
      <Inner {...props} />
    </WithStore>
  );
}
