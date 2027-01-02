"use client";

import { useEffect, useRef } from "react";
import { ShoppingBag } from "lucide-react";
import { BasketDrawer } from "@/components/cart/basket-drawer";
import { useCocoMemory } from "@/components/coco-memory";
import { formatNumber } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import { useCartQuery } from "@/lib/store/shop-api";
import { basketOpened } from "@/lib/store/ui-slice";
import { t } from "@/lib/messages";

const reduced = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Header basket button with a live count; opens the basket drawer. The bag
 * gives a little hop when the count goes up.
 */
export function CartLink() {
  const { user, status } = useAppSelector((s) => s.auth);
  const open = useAppSelector((s) => s.ui.basketOpen);
  const dispatch = useAppDispatch();
  const { data } = useCartQuery(
    { who: user?.id ?? "guest" },
    { skip: status === "loading" },
  );
  const count = data?.itemCount ?? 0;
  // Coco counts visits and notes a basket left for next time (D-117).
  useCocoMemory(data ? count : null);
  const bag = useRef<HTMLSpanElement>(null);
  const seen = useRef<number | null>(null);

  useEffect(() => {
    if (!data) return;
    const before = seen.current;
    seen.current = count;
    // Only a rise after the first load: not on arrival, not on removal.
    if (before === null || count <= before || reduced()) return;
    bag.current?.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.22) rotate(-8deg)", offset: 0.3 },
        { transform: "scale(0.94) rotate(4deg)", offset: 0.6 },
        { transform: "scale(1)" },
      ],
      { duration: 600, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [data, count]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => dispatch(basketOpened())}
        className="relative inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-cocoa transition-colors hover:bg-biscuit/35 focus-visible:outline-2 focus-visible:outline-burgundy"
      >
        <span ref={bag} data-basket-icon className="relative inline-flex">
          <ShoppingBag aria-hidden className="size-[1.15rem]" />
          {count > 0 ? (
            <span
              className="absolute -end-2 -top-1.5 inline-flex min-w-[1.1rem] justify-center rounded-full bg-burgundy px-1 text-[0.65rem] font-semibold leading-[1.1rem] text-ivory"
              aria-label={`${count} ${count === 1 ? t.cart.item : t.cart.items}`}
            >
              {formatNumber(count)}
            </span>
          ) : null}
        </span>
        <span className="ms-1 max-sm:sr-only">{t.nav.cart}</span>
      </button>
      <BasketDrawer />
    </>
  );
}
