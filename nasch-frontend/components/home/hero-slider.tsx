"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (cb: () => void) => {
  const m = matchMedia(REDUCE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/**
 * The hero slider (D-81): the live hero banners in turn. It moves on by
 * itself only for visitors who have not asked for less motion, stops while
 * pointed at or focused, and has a pause button (WCAG 2.2.2). Slides that
 * are not showing are inert, so keyboards and screen readers skip them.
 */
export function HeroSlider({
  slides,
  interval,
  label,
}: {
  slides: React.ReactNode[];
  /** Seconds per slide. */
  interval: number;
  label: string;
}) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const reduce = useSyncExternalStore(
    subscribeMotion,
    () => matchMedia(REDUCE).matches,
    () => true,
  );
  const n = slides.length;
  const go = (k: number) => setAt(((k % n) + n) % n);
  const running = !paused && !held && !reduce && n > 1;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setAt((k) => (k + 1) % n), interval * 1000);
    return () => clearInterval(timer);
  }, [running, interval, n]);

  const s = t.home;
  const ctl =
    "inline-flex size-11 items-center justify-center rounded-full border border-ivory/40 bg-cocoa/40 text-ivory backdrop-blur transition-colors hover:bg-cocoa/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className="relative"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false);
      }}
    >
      <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
        {slides.map((slide, k) => (
          <div
            key={k}
            role="group"
            aria-roledescription="slide"
            aria-label={s.slideOf
              .replace("{n}", `${k + 1}`)
              .replace("{total}", `${n}`)}
            inert={k !== at}
            className={cn(
              "transition-opacity duration-700 ease-soft",
              k === at ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            {slide}
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-4 z-20 mx-auto flex max-w-7xl items-center gap-2 px-4 sm:bottom-6 sm:px-6 lg:px-8">
        <button
          type="button"
          className={ctl}
          aria-label={s.slidePrev}
          onClick={() => go(at - 1)}
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          className={ctl}
          aria-label={s.slideNext}
          onClick={() => go(at + 1)}
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
        {reduce ? null : (
          <button
            type="button"
            className={ctl}
            aria-label={paused ? s.slidePlay : s.slidePause}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? (
              <Play aria-hidden className="size-4" />
            ) : (
              <Pause aria-hidden className="size-4" />
            )}
          </button>
        )}
        <div className="ms-2 flex items-center">
          {slides.map((_, k) => (
            <button
              key={k}
              type="button"
              aria-label={s.slideGo.replace("{n}", `${k + 1}`)}
              aria-current={k === at ? "true" : undefined}
              onClick={() => go(k)}
              className="group inline-flex size-11 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-gold"
            >
              <span
                className={cn(
                  "block h-1 rounded-full bg-ivory transition-all duration-500",
                  k === at ? "w-8" : "w-3 opacity-50 group-hover:opacity-80",
                )}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
