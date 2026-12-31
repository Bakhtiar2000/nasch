"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Mascot } from "@/components/delight/mascot";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";

/**
 * Chunk pays the hero a short visit (D-106) instead of standing in it: he pops up
 * at the visitor's first sign of life (a scroll, a pointer move, a tap or a key,
 * or after a few idle seconds), waves hello, hops, and leaves. Every time the
 * home page loads, including browsing back to it (owner's call, 2026-12-31).
 * Decoration only: never focusable, since he does not stay.
 */
const EVENTS = [
  "pointermove",
  "pointerdown",
  "scroll",
  "keydown",
  "touchstart",
];

// How long each part of the visit lasts, in milliseconds.
const WAVE = 4800;
const CHEER = 1300;
const LEAVE = 700;
const IDLE_FALLBACK = 4000;

type Phase = "waiting" | "wave" | "cheer" | "leave" | "gone";

export function HeroMascot({ big }: { big?: boolean }) {
  const [phase, setPhase] = useState<Phase>("waiting");

  // cacheComponents keeps a page left behind alive but hidden (<Activity>),
  // so its state survives the trip back. Reset him on hide; the effect below
  // re-runs when the home page shows again and schedules a fresh visit.
  useLayoutEffect(() => () => setPhase("waiting"), []);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    function stopListening() {
      for (const e of EVENTS) window.removeEventListener(e, arrive);
      clearTimeout(fallback);
    }
    function arrive() {
      stopListening();
      setPhase("wave");
      timers.push(
        setTimeout(() => setPhase("cheer"), WAVE),
        setTimeout(() => setPhase("leave"), WAVE + CHEER),
        setTimeout(() => setPhase("gone"), WAVE + CHEER + LEAVE),
      );
    }
    for (const e of EVENTS)
      window.addEventListener(e, arrive, { once: true, passive: true });
    const fallback = setTimeout(arrive, IDLE_FALLBACK);
    return () => {
      stopListening();
      timers.forEach(clearTimeout);
    };
  }, []);

  if (phase === "waiting" || phase === "gone") return null;
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-2 inset-e-4 z-10 sm:bottom-4 sm:inset-e-6 [&_.mascot-art]:h-auto",
        big
          ? "lg:bottom-auto lg:inset-e-10 lg:top-1/2 lg:-translate-y-1/2 xl:inset-e-20 [&_.mascot-art]:w-19 sm:[&_.mascot-art]:w-24 lg:[&_.mascot-art]:w-56 max-lg:[&_.mascot-bubble]:hidden"
          : "[&_.mascot-art]:w-18 sm:[&_.mascot-art]:w-28 [&_.mascot-bubble]:hidden",
      )}
    >
      <Mascot
        mood={phase === "wave" ? "wave" : "happy"}
        size={224}
        say={phase === "wave" ? t.delight.mascotHello : undefined}
        sayAt="top"
        className={phase === "leave" ? "mascot-leave" : "mascot-arrive"}
      />
    </div>
  );
}
