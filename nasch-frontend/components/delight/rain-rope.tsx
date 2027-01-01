"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { siteConfig } from "@/site.config";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { FLURRY_STATE, startFlurry } from "./cocoa-flurry";

/** How far the rope stretches (px) at a full pull. */
const MAX_PULL = 190;
/** Below this a release is a tap, not a pull. */
const MIN_STRENGTH = 0.1;
const USED_KEY = "nasch.rope.used";

const C = siteConfig.brand.colors;

// Whether this browser has pulled the rope before (then it stops hinting).
let usedNow = false;
const usedListeners = new Set<() => void>();
const readUsed = () => {
  if (usedNow) return true;
  try {
    return localStorage.getItem(USED_KEY) === "1";
  } catch {
    return false; // storage off: it keeps hinting
  }
};
const subscribeUsed = (f: () => void) => {
  usedListeners.add(f);
  return () => {
    usedListeners.delete(f);
  };
};
function markUsed() {
  usedNow = true;
  try {
    localStorage.setItem(USED_KEY, "1");
  } catch {
    /* remembered for this page only */
  }
  usedListeners.forEach((f) => f());
}

/**
 * Coco pulling the rope (D-114): `by` stretches it this many pixels, then
 * `release` lets go with that strength. His pull rains like the visitor's but
 * is not theirs, so the rope keeps hinting until they pull it themselves.
 */
const ROPE_TUG = "nasch:rope-tug";
type Tug = { by: number } | { release: number };
export function tugRope(detail: Tug) {
  window.dispatchEvent(new CustomEvent<Tug>(ROPE_TUG, { detail }));
}

/** How strong a pull of `dy` pixels is, 0..1. */
export const strengthOf = (dy: number) =>
  Math.min(1, Math.max(0, dy / MAX_PULL));

/** How long the rope looks for a strength: it resists towards the end. */
export const stretchOf = (s: number) => MAX_PULL * (1 - (1 - s) ** 2);

/** What the rain will be, for the meter beside the rope. */
export function rainWord(s: number): string {
  if (s < 0.35) return t.delight.ropeDrizzle;
  if (s < 0.7) return t.delight.ropeShower;
  return t.delight.ropeDownpour;
}

/**
 * The chocolate-rain rope (D-78): it hangs under the header, top right. Pull
 * it down and let go: the further it went, the heavier the rain (and pulling
 * again while it rains makes it heavier still). It springs back after each
 * pull. Keyboard: Arrow Down pulls further, Enter or Space lets go.
 */
export function RainRope() {
  const id = useId();
  const [strength, setStrength] = useState(0);
  const [extra, setExtra] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [raining, setRaining] = useState(false);
  // No hint in the server render; the browser knows.
  const used = useSyncExternalStore(subscribeUsed, readUsed, () => true);
  const start = useRef<number | null>(null);
  const spring = useRef<number | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    const on = (e: Event) => setRaining(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(FLURRY_STATE, on);
    return () => {
      window.removeEventListener(FLURRY_STATE, on);
      if (spring.current) cancelAnimationFrame(spring.current);
    };
  }, []);

  // Coco's pull: the same stretch, meter and rain, without marking it used.
  const tug = useRef<(d: Tug) => void>(() => {});
  useEffect(() => {
    const on = (e: Event) => tug.current((e as CustomEvent<Tug>).detail);
    window.addEventListener(ROPE_TUG, on);
    return () => window.removeEventListener(ROPE_TUG, on);
  }, []);

  /** Back to rest with a little bounce (at once for reduced motion). */
  const springBack = (from: number) => {
    if (spring.current) cancelAnimationFrame(spring.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setExtra(0);
      return;
    }
    let x = from;
    let v = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      v += (-260 * x - 14 * v) * dt;
      x += v * dt;
      if (Math.abs(x) < 0.4 && Math.abs(v) < 6) {
        setExtra(0);
        spring.current = null;
        return;
      }
      setExtra(x);
      spring.current = requestAnimationFrame(step);
    };
    spring.current = requestAnimationFrame(step);
  };

  const release = (s: number, byCoco = false) => {
    setDragging(false);
    start.current = null;
    if (s >= MIN_STRENGTH) {
      startFlurry(s);
      if (!byCoco) {
        navigator.vibrate?.(Math.round(10 + 30 * s));
        markUsed();
      }
    }
    setStrength(0);
    springBack(stretchOf(s));
  };

  useEffect(() => {
    tug.current = (d) => {
      if ("release" in d) return release(d.release, true);
      if (spring.current) cancelAnimationFrame(spring.current);
      const by = Math.min(MAX_PULL, Math.max(0, d.by));
      setExtra(by);
      setStrength(1 - Math.sqrt(1 - by / MAX_PULL));
    };
  });

  if (!siteConfig.delight.rainRope || !siteConfig.delight.cocoaFlurry)
    return null;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (spring.current) cancelAnimationFrame(spring.current);
    start.current = e.clientY - (extra > 0 ? extra : 0);
    moved.current = false;
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (start.current === null) return;
    const dy = e.clientY - start.current;
    if (dy > 4) moved.current = true;
    const s = strengthOf(dy);
    setStrength(s);
    setExtra(stretchOf(s));
  };
  const onPointerUp = () => {
    if (start.current === null) return;
    // A tap without a pull is a little tug: a light drizzle.
    release(moved.current ? strength : 0.3);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const s = Math.min(1, strength + 0.2);
      setStrength(s);
      setExtra(stretchOf(s));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const s = Math.max(0, strength - 0.2);
      setStrength(s);
      setExtra(stretchOf(s));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      release(Math.max(strength, 0.45));
    } else if (e.key === "Escape") {
      setStrength(0);
      springBack(extra);
    }
  };

  const rest = 38;
  const len = rest + Math.max(-12, extra);
  const pulling = dragging || strength > 0;

  return (
    <div className="pointer-events-none absolute right-3 top-full z-30 flex flex-col items-center sm:right-6 lg:right-8 print:hidden">
      <div
        className={cn(
          "flex flex-col items-center",
          !pulling && extra === 0 && "rope-idle",
        )}
      >
        <svg
          aria-hidden
          width="12"
          height={len}
          viewBox={`0 0 12 ${len}`}
          className="block overflow-visible"
        >
          <line
            x1="6"
            y1="0"
            x2="6"
            y2={len}
            stroke={C.caramel}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="6"
            y1="0"
            x2="6"
            y2={len}
            stroke={C.cocoa}
            strokeOpacity="0.45"
            strokeWidth="5"
            strokeDasharray="2.5 3.5"
          />
        </svg>
        <button
          type="button"
          data-rope-handle
          aria-label={t.delight.ropeLabel}
          aria-describedby={`${id}-hint`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => release(0)}
          onKeyDown={onKeyDown}
          onBlur={() => strength > 0 && !dragging && release(0)}
          style={{ touchAction: "none" }}
          className={cn(
            "group pointer-events-auto relative -mt-1 flex size-11 cursor-grab touch-none items-start justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy active:cursor-grabbing",
            !used && !pulling && "rope-hint",
          )}
        >
          <svg
            aria-hidden
            width="30"
            height="40"
            viewBox="0 0 30 40"
            className={cn(
              "transition-transform duration-300 ease-soft",
              pulling ? "scale-110" : "group-hover:scale-110",
            )}
          >
            <circle cx="15" cy="13" r="11" fill={C.cocoa} />
            <circle cx="11" cy="9" r="3.2" fill={C.caramel} opacity="0.5" />
            <rect x="4.5" y="11" width="21" height="4" rx="2" fill={C.gold} />
            <g stroke={C.gold} strokeWidth="1.6" strokeLinecap="round">
              {[9, 12, 15, 18, 21].map((x) => (
                <line key={x} x1={x} y1="24" x2={x + (x - 15) * 0.25} y2="36" />
              ))}
            </g>
          </svg>
          <span
            id={`${id}-hint`}
            className={cn(
              "pointer-events-none absolute right-full top-1 mr-2 w-max max-w-[11rem] rounded-xl border border-biscuit/70 bg-ivory px-3 py-1.5 text-left text-xs font-medium text-cocoa shadow-lift transition-[opacity,transform] duration-300 ease-soft",
              pulling
                ? "translate-x-0 opacity-100"
                : "translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100",
            )}
          >
            {pulling ? (
              <span className="flex items-center gap-2">
                <span className="font-display text-sm italic">
                  {rainWord(strength)}
                </span>
                <span aria-hidden className="flex items-end gap-0.5">
                  {[0.2, 0.4, 0.6, 0.8, 1].map((lvl) => (
                    <span
                      key={lvl}
                      className={cn(
                        "w-1 rounded-full transition-colors",
                        strength >= lvl - 0.1 ? "bg-burgundy" : "bg-biscuit",
                      )}
                      style={{ height: `${4 + lvl * 8}px` }}
                    />
                  ))}
                </span>
              </span>
            ) : raining ? (
              t.delight.ropeMore
            ) : (
              t.delight.ropeHint
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
