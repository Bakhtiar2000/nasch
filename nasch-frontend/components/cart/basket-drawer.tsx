"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CartLine } from "@/components/cart/cart-line";
import { Mascot } from "@/components/delight/mascot";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics/client";
import { formatMoney, formatNumber } from "@/lib/format";
import { t } from "@/lib/messages";
import { apiMessage } from "@/lib/store/base-api";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import {
  useCartQuery,
  useRemoveFromCartMutation,
  useSetQuantityMutation,
} from "@/lib/store/shop-api";
import { basketClosed } from "@/lib/store/ui-slice";

/**
 * The basket as a panel from the right (D-89), opened by the header's basket
 * button and by "View basket". A modal <dialog>: focus moves in and stays in,
 * Escape and the backdrop close it, the page behind is inert. It closes itself when the
 * visitor moves to another page (a product, checkout). /cart still exists for
 * links and for anyone who opens it directly.
 */
export function BasketDrawer() {
  const open = useAppSelector((s) => s.ui.basketOpen);
  const dispatch = useAppDispatch();
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const close = () => dispatch(basketClosed());

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      track("view_cart", {});
      const html = document.documentElement;
      const before = html.style.overflow;
      html.style.overflow = "hidden";
      return () => {
        html.style.overflow = before;
      };
    }
    if (!open && d.open) d.close();
  }, [open]);

  // A link inside (a product, checkout) moved the visitor on: close behind it.
  const at = useRef(pathname);
  useEffect(() => {
    if (at.current !== pathname) dispatch(basketClosed());
    at.current = pathname;
  }, [pathname, dispatch]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="basket-title"
      onClose={close}
      onClick={(e) => {
        // The backdrop, or any link inside (it navigates; the panel goes with it).
        if (
          e.target === e.currentTarget ||
          (e.target as HTMLElement).closest("a[href]")
        )
          close();
      }}
      className="fixed inset-y-0 inset-e-0 inset-s-auto m-0 h-dvh max-h-dvh w-full max-w-md translate-x-full flex-col overflow-hidden bg-ivory p-0 text-cocoa shadow-lift transition-[translate,overlay,display] transition-discrete duration-300 ease-soft open:flex open:translate-x-0 starting:open:translate-x-full backdrop:bg-cocoa/0 backdrop:backdrop-blur-[2px] backdrop:transition-[background-color,overlay,display] backdrop:transition-discrete backdrop:duration-300 open:backdrop:bg-cocoa/45 starting:open:backdrop:bg-cocoa/0 motion-reduce:transition-none motion-reduce:backdrop:transition-none"
    >
      {/* Always mounted: it reads the same cached basket as the header, and
          stays filled while the panel slides away. */}
      <BasketContents onClose={close} />
    </dialog>
  );
}

function BasketContents({ onClose }: { onClose: () => void }) {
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

  const update = async (variantId: string, quantity: number) => {
    setMessage(null);
    try {
      await setQty({ variantId, quantity }).unwrap();
    } catch (e) {
      setMessage(apiMessage(e, t.errors.generic));
    }
  };

  const count = cart?.itemCount ?? 0;

  return (
    <>
      <header className="flex items-center justify-between gap-3 border-b border-biscuit/60 px-5 py-4">
        <h2
          id="basket-title"
          className="font-display text-2xl font-semibold leading-tight"
        >
          {t.cart.title}
          {count > 0 ? (
            <span className="ms-2 font-sans text-sm font-normal text-cocoa/70">
              {formatNumber(count)} {count === 1 ? t.cart.item : t.cart.items}
            </span>
          ) : null}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-10 items-center justify-center rounded-full text-cocoa transition-colors hover:bg-biscuit/40 focus-visible:outline-2 focus-visible:outline-burgundy"
        >
          <X aria-hidden className="size-5" />
          <span className="sr-only">{t.cart.close}</span>
        </button>
      </header>

      {isLoading || status === "loading" ? (
        <p role="status" className="px-5 py-8">
          {t.common.loading}
        </p>
      ) : isError ? (
        <p role="alert" className="px-5 py-8 text-burgundy">
          {apiMessage(error, t.errors.generic)}
        </p>
      ) : !cart || cart.lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-10 text-center">
          <Mascot
            mood="curious"
            size={96}
            say={t.delight.mascotEmpty}
            sayAt="top"
            className="mascot-enter mt-14"
          />
          <p className="font-display text-2xl font-semibold">{t.cart.empty}</p>
          <Button asChild>
            <Link href="/shop" onClick={onClose}>
              {t.cart.keepShopping}
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <ul className="flex-1 divide-y divide-biscuit overflow-y-auto overscroll-contain px-5">
            {cart.lines.map((l) => (
              <CartLine
                key={l.variantId}
                line={l}
                compact
                onQuantity={update}
                onRemove={(line) =>
                  remove({
                    variantId: line.variantId,
                    productId: line.productId,
                  })
                }
              />
            ))}
          </ul>
          <footer className="space-y-3 border-t border-biscuit/60 bg-cream/60 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
            <p className="flex justify-between text-lg font-medium">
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
              <Button asChild size="lg" className="w-full">
                <Link href="/checkout">{t.cart.checkout}</Link>
              </Button>
            ) : (
              <>
                <Button disabled size="lg" className="w-full">
                  {t.cart.checkout}
                </Button>
                <p role="status" className="text-sm text-burgundy">
                  {t.cart.reviewFirst}
                </p>
              </>
            )}
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={onClose}
            >
              {t.cart.keepShopping}
            </Button>
          </footer>
        </>
      )}
    </>
  );
}
