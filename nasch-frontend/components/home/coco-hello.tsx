"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { track, visitorIdForCoco } from "@/lib/analytics/client";
import { noteOutcome, noteSaid, type Outcome } from "@/lib/coco/memory";
import {
  dhakaToday,
  pickLine,
  type CocoConfig,
  type Pick,
} from "@/lib/coco/pick";
import { cocoSeated, holdCoco } from "@/lib/coco/seat";
import { POPUP_OPENED, popupSince, updateMemory } from "@/lib/coco/store";
import { t } from "@/lib/messages";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useJourneyGuestQuery,
  useJourneyMeQuery,
} from "@/lib/store/journey-api";
import { useCartQuery } from "@/lib/store/shop-api";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/site.config";

/** He waits this long on his seat before speaking, and at most this long for facts. */
const SETTLE_MS = 1200;
const WAIT_MS = 4000;
/** A line stays this long (not while hovered or focused), then fades. */
const STAY_MS = 6500;
const HUSHED_MS = 2400;
const FADE_MS = 300;

type Phase = "waiting" | "open" | "hushed" | "leaving" | "done";

/** Where the bubble hangs: under the header, its tail at Coco on his seat. */
function placeOf(width: number) {
  const logo = document.querySelector('[data-guide-seat="logo"] a');
  const header = document.querySelector("header.site-header");
  if (!logo || !header) return null;
  const vw = document.documentElement.clientWidth;
  const coco = logo.getBoundingClientRect().right + 6 + 27;
  const left = Math.max(8, Math.min(coco - 36, vw - width - 8));
  return {
    left,
    top: header.getBoundingClientRect().bottom + 10,
    tail: Math.max(14, Math.min(coco - left, width - 20)),
  };
}

/**
 * Coco greets a visitor from his seat by the logo (D-117): at most one line
 * a visit, picked by `lib/coco/pick.ts` from what this browser remembers and
 * what the backend knows (their order, occasion, name). It hangs under the
 * header for a few seconds, never covers the page's controls, and can be
 * closed or hushed for a month. Screen readers hear it politely.
 */
export function CocoHello({ config }: { config: CocoConfig }) {
  const { user, status } = useAppSelector((s) => s.auth);
  const customer = status === "authenticated" && user?.role === "CUSTOMER";
  const [visitorId] = useState(() =>
    typeof window === "undefined" ? undefined : visitorIdForCoco(),
  );
  const me = useJourneyMeQuery(user?.id ?? "", { skip: !customer });
  const guest = useJourneyGuestQuery(visitorId ?? "", {
    skip: status !== "anonymous" || !visitorId,
  });
  const cart = useCartQuery(
    { who: user?.id ?? "guest" },
    { skip: status === "loading" },
  );

  const [phase, setPhase] = useState<Phase>("waiting");
  const [line, setLine] = useState<Pick | null>(null);
  const [place, setPlace] = useState<ReturnType<typeof placeOf>>(null);
  const card = useRef<HTMLDivElement>(null);
  const decided = useRef(false);
  const [deadline, setDeadline] = useState(false);
  const [settled, setSettled] = useState(false);
  const pinned = useRef(false);

  // Hold him on his seat while he may speak; let go when done.
  useEffect(() => {
    if (!siteConfig.delight.mascot || navigator.webdriver) return;
    holdCoco(true);
    const a = setTimeout(() => setSettled(true), SETTLE_MS);
    const b = setTimeout(() => setDeadline(true), WAIT_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      holdCoco(false);
    };
  }, []);

  const ready =
    settled &&
    (deadline ||
      (status !== "loading" &&
        !cart.isLoading &&
        !me.isLoading &&
        !guest.isLoading));

  // Decide once: a line, or nothing this page view.
  const decide = useCallback(() => {
    if (decided.current) return;
    decided.current = true;
    const now = Date.now();
    const m = cocoSeated() ? updateMemory((x) => x) : null;
    const p =
      m &&
      pickLine({
        now,
        memory: m,
        facts: (customer ? me.data : guest.data) ?? null,
        signedIn: status === "authenticated",
        basketItems: cart.data?.itemCount ?? 0,
        config,
        popupThisVisit:
          popupSince(m.visitAt) || !!document.querySelector("dialog[open]"),
        today: dhakaToday(now),
        hour: new Date(now).getHours(),
      });
    if (!p) {
      holdCoco(false);
      setPhase("done");
      return;
    }
    updateMemory((x) =>
      noteSaid(x, now, {
        key: p.key,
        stage: p.stage,
        line: p.text,
        next: p.next,
      }),
    );
    track("coco_shown", { listName: p.stage });
    setLine(p);
    setPhase("open");
  }, [customer, me.data, guest.data, status, cart.data, config]);

  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(decide, 0);
    return () => clearTimeout(id);
  }, [ready, decide]);

  // Placed under the header, and kept there as the window changes.
  useEffect(() => {
    if (phase !== "open" && phase !== "hushed") return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        setPlace(placeOf(card.current?.offsetWidth ?? 300)),
      );
    };
    measure();
    addEventListener("resize", measure, { passive: true });
    addEventListener("scroll", measure, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", measure);
      removeEventListener("scroll", measure);
    };
  }, [phase]);

  const end = useCallback(
    (outcome: Outcome | null) => {
      if (outcome && line) {
        updateMemory((x) => noteOutcome(x, Date.now(), outcome, !!line.action));
        if (outcome === "clicked")
          track("coco_clicked", { listName: line.stage });
        if (outcome === "hushed")
          track("coco_hushed", { listName: line.stage });
      }
      setPhase(outcome === "hushed" ? "hushed" : "leaving");
    },
    [line],
  );

  // It stays a while, longer while the visitor is reading or using it.
  useEffect(() => {
    if (phase !== "open" && phase !== "hushed") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => (phase === "hushed" ? setPhase("leaving") : end("timeout")),
        phase === "hushed" ? HUSHED_MS : STAY_MS,
      );
    };
    const el = card.current;
    const pin = () => {
      pinned.current = true;
      clearTimeout(timer);
    };
    const unpin = () => {
      pinned.current = false;
      arm();
    };
    const out = (e: FocusEvent) => {
      if (!el?.contains(e.relatedTarget as Node | null)) unpin();
    };
    arm();
    el?.addEventListener("pointerenter", pin);
    el?.addEventListener("pointerleave", unpin);
    el?.addEventListener("focusin", pin);
    el?.addEventListener("focusout", out);
    // The welcome pop-up takes the stage: he makes way, no harm done.
    const makeWay = () => setPhase("leaving");
    addEventListener(POPUP_OPENED, makeWay);
    return () => {
      clearTimeout(timer);
      el?.removeEventListener("pointerenter", pin);
      el?.removeEventListener("pointerleave", unpin);
      el?.removeEventListener("focusin", pin);
      el?.removeEventListener("focusout", out);
      removeEventListener(POPUP_OPENED, makeWay);
    };
  }, [phase, end]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const id = setTimeout(() => {
      setPhase("done");
      holdCoco(false);
    }, FADE_MS);
    return () => clearTimeout(id);
  }, [phase]);

  if (!line || phase === "waiting" || phase === "done") return null;
  return (
    <div
      ref={card}
      role="status"
      aria-label={t.coco.region}
      style={
        place
          ? { left: place.left, top: place.top }
          : { visibility: "hidden", left: 0, top: 0 }
      }
      className={cn(
        "fixed z-[45] w-max max-w-[min(20rem,calc(100vw-1rem))] rounded-2xl border border-biscuit/70 bg-ivory py-3 ps-4 pe-10 text-cocoa shadow-lift print:hidden",
        "motion-safe:transition-opacity motion-safe:duration-300",
        phase === "leaving" && "opacity-0",
      )}
    >
      {/* The tail, up at him on his seat. */}
      <span
        aria-hidden
        style={{ left: place?.tail ?? 24 }}
        className="absolute -top-1.5 size-3 -translate-x-1/2 rotate-45 border-s border-t border-biscuit/70 bg-ivory"
      />
      <button
        type="button"
        onClick={() => end("closed")}
        aria-label={t.coco.close}
        className="absolute end-2 top-2 inline-flex size-7 items-center justify-center rounded-full text-cocoa/60 transition-colors hover:bg-cream hover:text-cocoa focus-visible:outline-2 focus-visible:outline-gold"
      >
        <X aria-hidden className="size-4" />
      </button>
      <p className="text-sm leading-snug text-pretty">
        <strong className="font-semibold text-burgundy">
          {siteConfig.delight.mascotName}:
        </strong>{" "}
        {phase === "hushed" ? t.coco.hushed : line.text}
      </p>
      {phase === "hushed" ? null : (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {line.action ? (
            <Link
              href={line.action.href}
              onClick={() => end("clicked")}
              className="inline-flex h-8 items-center rounded-full bg-cocoa px-3.5 text-xs font-semibold text-ivory transition-transform duration-300 ease-soft hover:-translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {line.action.label}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => end("hushed")}
            className="text-xs text-cocoa/70 underline-offset-2 hover:text-cocoa hover:underline focus-visible:outline-2 focus-visible:outline-gold"
          >
            {t.coco.hush}
          </button>
        </div>
      )}
    </div>
  );
}
