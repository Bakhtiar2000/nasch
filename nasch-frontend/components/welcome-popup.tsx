"use client";

import Link from "next/link";
import { POPUP_OPENED } from "@/lib/coco/store";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Copy, X } from "lucide-react";
import { ProductImage } from "@/components/catalogue/product-image";
import { Mascot } from "@/components/delight/mascot";
import { RichText } from "@/components/rich-text/rich-text";
import { Button } from "@/components/ui/button";
import { needsChoice } from "@/lib/analytics/consent";
import {
  currentConsent,
  isOptedOut,
  subscribeConsent,
  TAGS,
} from "@/lib/analytics/vendors";
import { t } from "@/lib/messages";
import {
  POPUP_SEEN_KEY,
  popupAllowedOn,
  popupDue,
  readSeen,
  type PublicPopup,
} from "@/lib/popup";
import { cn } from "@/lib/utils";

/** Exit intent on a phone cannot be read from the pointer: show it after a while instead. */
const TOUCH_EXIT_MS = 20_000;

/**
 * The welcome pop-up (D-75), as industry practice has it: it waits for its
 * trigger (a delay, a scroll depth or the pointer leaving the window), waits
 * for the cookie question to be answered, shows at most as often as staff
 * chose, and keeps out of checkout, sign-in and order pages. A native modal
 * <dialog>: focus moves in and back out, the page behind is inert, Escape or
 * a click outside closes it.
 */
export function WelcomePopup({ popup }: { popup: PublicPopup }) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!popupAllowedOn(popup.pages, pathname)) return;
    const mark = `${popup.id}:${popup.version}`;
    try {
      const seen = readSeen(localStorage.getItem(POPUP_SEEN_KEY));
      const session = sessionStorage.getItem(POPUP_SEEN_KEY) === mark;
      if (!popupDue(popup, seen, session, Date.now())) return;
    } catch {
      // Without storage it could not remember being closed: stay away.
      return;
    }

    const stops: (() => void)[] = [];
    const stop = () => stops.splice(0).forEach((f) => f());

    const show = () => {
      // Never on top of another dialog (a gallery, a confirmation).
      if (document.querySelector("dialog[open]")) return;
      try {
        localStorage.setItem(
          POPUP_SEEN_KEY,
          JSON.stringify({
            id: popup.id,
            version: popup.version,
            at: Date.now(),
          }),
        );
        sessionStorage.setItem(POPUP_SEEN_KEY, mark);
      } catch {
        return;
      }
      setOpen(true);
      // Coco makes way (D-117): never two voices at once.
      window.dispatchEvent(new Event(POPUP_OPENED));
    };
    // The cookie question comes first; the pop-up follows once it is answered.
    const fire = () => {
      stop();
      if (!needsChoice(TAGS, currentConsent(), isOptedOut())) return show();
      const off = subscribeConsent(() => {
        if (needsChoice(TAGS, currentConsent(), isOptedOut())) return;
        off();
        show();
      });
      stops.push(off);
    };

    const after = (ms: number) => {
      const id = setTimeout(fire, ms);
      stops.push(() => clearTimeout(id));
    };
    if (popup.trigger === "DELAY") after(popup.triggerValue * 1000);
    else if (popup.trigger === "SCROLL") {
      const check = () => {
        const el = document.documentElement;
        const depth = ((scrollY + innerHeight) / el.scrollHeight) * 100;
        if (depth >= popup.triggerValue) fire();
      };
      addEventListener("scroll", check, { passive: true });
      stops.push(() => removeEventListener("scroll", check));
      check();
    } else if (matchMedia("(hover: none)").matches) after(TOUCH_EXIT_MS);
    else {
      const leave = (e: MouseEvent) => {
        if (!e.relatedTarget && e.clientY <= 0) fire();
      };
      document.addEventListener("mouseout", leave);
      stops.push(() => document.removeEventListener("mouseout", leave));
    }
    return stop;
  }, [pathname, popup]);

  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);

  if (!open) return null;
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      aria-labelledby="welcome-title"
      onClose={() => setOpen(false)}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog itself.
        if (e.target === e.currentTarget) close();
      }}
      className="popup-dialog m-auto w-[min(calc(100%_-_2rem),var(--w))] max-w-none overflow-visible bg-transparent p-0 text-cocoa backdrop:bg-cocoa/55 backdrop:backdrop-blur-sm"
      style={
        { "--w": popup.imageUrl ? "52rem" : "30rem" } as React.CSSProperties
      }
    >
      <PopupCard popup={popup} onClose={close} />
    </dialog>
  );
}

/** What the pop-up shows: also the console's live preview, so the two match. */
export function PopupCard({
  popup,
  onClose,
  className,
}: {
  popup: Pick<
    PublicPopup,
    | "title"
    | "body"
    | "imageUrl"
    | "imageAlt"
    | "ctaLabel"
    | "ctaHref"
    | "couponCode"
  >;
  onClose?: () => void;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!popup.couponCode) return;
    try {
      await navigator.clipboard.writeText(popup.couponCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      /* the code stays on screen to copy by hand */
    }
  };
  const image = !!popup.imageUrl;
  return (
    <div
      className={cn(
        "relative grid max-h-[calc(100dvh-2rem)] overflow-hidden rounded-[1.75rem] border border-biscuit/60 bg-ivory text-cocoa shadow-lift",
        image && "md:grid-cols-[1fr_1.1fr]",
        className,
      )}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t.popup.close}
        className="absolute end-3 top-3 z-10 inline-flex size-10 items-center justify-center rounded-full bg-ivory/90 text-cocoa shadow-soft backdrop-blur transition-[transform,background-color] duration-300 ease-soft hover:rotate-90 hover:bg-ivory focus-visible:outline-2 focus-visible:outline-burgundy"
      >
        <X aria-hidden className="size-5" />
      </button>

      {popup.imageUrl ? (
        <ProductImage
          src={popup.imageUrl}
          alt={popup.imageAlt ?? ""}
          sizes="(min-width: 768px) 26rem, 100vw"
          className="aspect-[4/3] h-full md:aspect-auto"
        />
      ) : null}

      <div className="stagger overflow-y-auto px-6 pb-7 pt-8 sm:px-8">
        {image ? null : (
          <div className="-mt-2 mb-3 flex justify-center">
            <Mascot mood="happy" size={92} className="mascot-enter" />
          </div>
        )}
        <h2
          id="welcome-title"
          className={cn(
            "text-balance font-display text-3xl font-semibold leading-tight sm:text-4xl",
            image ? "pe-8" : "text-center",
          )}
          style={{ "--i": 0 } as React.CSSProperties}
        >
          {popup.title}
        </h2>
        {popup.body.length ? (
          <div style={{ "--i": 1 } as React.CSSProperties}>
            <RichText
              doc={popup.body}
              size="sm"
              className={cn("mt-4", !image && "text-center")}
            />
          </div>
        ) : null}

        {popup.couponCode ? (
          <div
            className="mt-6 flex items-center gap-2 rounded-2xl border border-dashed border-caramel bg-cream/70 p-2 ps-4"
            style={{ "--i": 2 } as React.CSSProperties}
          >
            <span className="flex-1 text-start">
              <span className="eyebrow block text-cocoa/70">
                {t.popup.codeLabel}
              </span>
              <span className="font-mono text-lg font-semibold tracking-widest">
                {popup.couponCode}
              </span>
            </span>
            <Button type="button" size="sm" variant="outline" onClick={copy}>
              {copied ? (
                <Check aria-hidden className="size-4" />
              ) : (
                <Copy aria-hidden className="size-4" />
              )}
              {copied ? t.popup.copied : t.popup.copy}
            </Button>
            <span className="sr-only" aria-live="polite">
              {copied ? t.popup.copied : ""}
            </span>
          </div>
        ) : null}

        <div
          className={cn(
            "mt-6 flex flex-wrap items-center gap-3",
            !image && "justify-center",
          )}
          style={{ "--i": 3 } as React.CSSProperties}
        >
          {popup.ctaLabel && popup.ctaHref ? (
            <Button asChild size="lg">
              <Link href={popup.ctaHref} onClick={onClose}>
                {popup.ctaLabel}
              </Link>
            </Button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="link-draw text-sm text-cocoa/75 transition-colors hover:text-cocoa"
          >
            {t.popup.noThanks}
          </button>
        </div>
      </div>
    </div>
  );
}
