"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Phone, X } from "lucide-react";
import { SocialIcon } from "@/components/brand/social-icons";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/site.config";

export type FooterContact = {
  phone: string | null;
  email: string | null;
  /** The WhatsApp chat's address, with the store's first message ready. */
  whatsApp: string | null;
};

const ROW =
  "flex min-w-0 items-center gap-2.5 rounded-lg bg-cream px-3 py-1.5 text-sm font-semibold text-cocoa transition-colors hover:bg-biscuit/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

/** How long it stays once seen, unless the pointer or focus is on it. */
const STAY_MS = 5000;
const FADE_MS = 400;

/**
 * What Coco says in the footer (D-113): the store's phone, email and WhatsApp
 * from Settings, each only when set, with a close button. With none set it is
 * his plain "Come back soon!". It floats over the footer's links beside him
 * (to his left from sm up, above him on a phone) and takes no room of its own.
 * It goes by itself 5 s after the visitor first sees it (on the home page,
 * once the guide has landed), waiting while the pointer or focus is on it.
 */
export function FooterHelloCard({ phone, email, whatsApp }: FooterContact) {
  const [state, setState] = useState<"open" | "leaving" | "closed">("open");
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = card.current;
    if (!el || state !== "open") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onScreen = false;
    let inside = false;
    // The home-page guide hides it until he lands (globals.css).
    const shown = () => {
      const g = document.documentElement.dataset.mascotGuide;
      return g === undefined || g === "footer";
    };
    const arm = () => {
      if (timer || inside || !onScreen || !shown()) return;
      timer = setTimeout(() => setState("leaving"), STAY_MS);
    };
    const disarm = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      arm();
    });
    io.observe(el);
    const mo = new MutationObserver(arm);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-mascot-guide"],
    });
    const enter = () => {
      inside = true;
      disarm();
    };
    const leave = () => {
      inside = el.matches(":hover") || el.contains(document.activeElement);
      arm();
    };
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("focusin", enter);
    el.addEventListener("focusout", leave);
    return () => {
      disarm();
      io.disconnect();
      mo.disconnect();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("focusin", enter);
      el.removeEventListener("focusout", leave);
    };
  }, [state]);

  useEffect(() => {
    if (state !== "leaving") return;
    const id = setTimeout(() => setState("closed"), FADE_MS);
    return () => clearTimeout(id);
  }, [state]);

  if (state === "closed") return null;
  const rich = !!(phone || email || whatsApp);
  return (
    <div
      ref={card}
      data-footer-hello
      className={cn(
        "absolute z-20 rounded-2xl border border-biscuit/70 bg-ivory text-cocoa shadow-lift",
        rich
          ? // Above him on a phone, its right edge on the footer's (he stands
            // 5rem in); to his left from sm up.
            "-end-20 bottom-full mb-3 w-[min(20rem,calc(100vw-2rem))] p-4 sm:bottom-2 sm:end-full sm:mb-0 sm:me-2 sm:w-80"
          : "end-full top-1 me-1 w-max max-w-[13rem] px-3.5 py-2 font-display text-base italic leading-snug",
        state === "leaving" && "opacity-0",
      )}
    >
      {rich ? (
        <>
          <button
            type="button"
            onClick={() => setState("closed")}
            aria-label={t.popup.close}
            className="absolute end-2 top-2 inline-flex size-7 items-center justify-center rounded-full text-cocoa/60 transition-colors hover:bg-cream hover:text-cocoa focus-visible:outline-2 focus-visible:outline-gold"
          >
            <X aria-hidden className="size-4" />
          </button>
          <p className="pe-6 text-sm leading-snug">
            <strong className="font-semibold text-burgundy">
              {siteConfig.delight.mascotName}:
            </strong>{" "}
            {t.delight.mascotHello}
          </p>
          {phone || email ? (
            <ul className="mt-3 space-y-2">
              {phone ? (
                <li>
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                    className={ROW}
                  >
                    <Phone aria-hidden className="size-4 shrink-0" />
                    <span className="truncate">{phone}</span>
                  </a>
                </li>
              ) : null}
              {email ? (
                <li>
                  <a href={`mailto:${email}`} className={ROW}>
                    <Mail aria-hidden className="size-4 shrink-0" />
                    <span className="truncate">{email}</span>
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
          {whatsApp ? (
            <a
              href={whatsApp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.social.chat}
              className="mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-whatsapp px-4 text-sm font-semibold text-ivory shadow-soft transition-transform duration-300 ease-soft hover:-translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-whatsapp"
            >
              <SocialIcon network="whatsapp" className="size-4" />
              {t.delight.mascotWhatsApp}
            </a>
          ) : null}
        </>
      ) : (
        t.delight.mascotFooter
      )}
      {/* The tail: down at him on a phone, right at him from sm up. */}
      <span
        aria-hidden
        className={cn(
          "absolute size-3 rotate-45 border-biscuit/70 bg-ivory",
          rich
            ? "-bottom-1.5 end-27 border-b border-e sm:bottom-6 sm:-end-1.5 sm:border-b-0 sm:border-t"
            : "-end-1.5 top-4 border-e border-t",
        )}
      />
    </div>
  );
}
