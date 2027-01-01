"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { siteConfig } from "@/site.config";
import { t } from "@/lib/messages";
import type { FlurryHandle } from "./flurry-engine";

/** Start (with a strength 0..1) or stop from anywhere: see startFlurry / stopFlurry. */
const FLURRY = "nasch:flurry";
/** The overlay announces whether it is running, so the rope can say the right thing. */
export const FLURRY_STATE = "nasch:flurry-state";

type Request = { action: "start"; intensity: number } | { action: "stop" };

// Whether it is raining now, for anyone who asks later than the last
// FLURRY_STATE (a mascot that mounts mid-rain still makes its face).
let raining = false;
export const isRaining = () => raining;
export function subscribeRain(f: () => void) {
  window.addEventListener(FLURRY_STATE, f);
  return () => window.removeEventListener(FLURRY_STATE, f);
}

/** Rain chocolate: `intensity` is how hard the rope was pulled (0..1). Again while it rains: heavier. */
export function startFlurry(intensity: number) {
  window.dispatchEvent(
    new CustomEvent<Request>(FLURRY, {
      detail: { action: "start", intensity },
    }),
  );
}

export function stopFlurry() {
  window.dispatchEvent(
    new CustomEvent<Request>(FLURRY, { detail: { action: "stop" } }),
  );
}
/** "off": this visitor stopped it once; it no longer starts by itself. */
const OFF_KEY = "nasch.flurry";
/** Set once it has played in this tab, so it greets a visit, not every page. */
const SEEN_KEY = "nasch.flurry.seen";

const store = {
  get(s: Storage | undefined, k: string) {
    try {
      return s?.getItem(k) ?? null;
    } catch {
      return null;
    }
  },
  set(s: Storage | undefined, k: string, v: string | null) {
    try {
      if (v === null) s?.removeItem(k);
      else s?.setItem(k, v);
    } catch {
      /* storage off: it simply forgets */
    }
  },
};

/**
 * The chocolate snow overlay (site.config.ts → delight.cocoaFlurry). It plays
 * by itself once per visit on the home page, a few seconds after the page has
 * settled — never for visitors who ask for reduced motion, and never in
 * automated browsers (tests, measurements). The canvas lets every click
 * through; Escape or the small button stops it.
 */
export function CocoaFlurry() {
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState(0);
  const intensity = useRef(0.5);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<FlurryHandle | null>(null);

  const finish = useCallback(() => {
    handle.current?.stop();
    handle.current = null;
    setRunning(false);
  }, []);

  // Requests from the rope (or anywhere else). Coco takes no notice (D-107).
  useEffect(() => {
    if (!siteConfig.delight.cocoaFlurry) return;
    const on = (e: Event) => {
      const req = (e as CustomEvent<Request>).detail;
      if (req.action === "stop") return finish();
      // Asking for it means they like it: let it greet later visits again.
      store.set(localStorage, OFF_KEY, null);
      // Still falling: it simply gets heavier. Otherwise a fresh shower.
      if (handle.current?.boost(req.intensity)) return;
      handle.current?.stop();
      handle.current = null;
      intensity.current = req.intensity;
      setRunning(true);
      setRun((n) => n + 1);
    };
    window.addEventListener(FLURRY, on);
    return () => window.removeEventListener(FLURRY, on);
  }, [finish]);

  // Plays once per visit on the home page.
  useEffect(() => {
    if (!siteConfig.delight.cocoaFlurry) return;
    const home = location.pathname === "/";
    if (
      !home ||
      navigator.webdriver ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      store.get(localStorage, OFF_KEY) === "off" ||
      store.get(sessionStorage, SEEN_KEY)
    )
      return;
    const timer = setTimeout(() => {
      store.set(sessionStorage, SEEN_KEY, "1");
      intensity.current = 0.5;
      setRunning(true);
    }, 2800);
    return () => clearTimeout(timer);
  }, []);

  // Run the engine while the canvas is up; it is fetched only when needed.
  useEffect(() => {
    raining = running;
    window.dispatchEvent(new CustomEvent(FLURRY_STATE, { detail: running }));
    if (!running) return;
    let live = true;
    void import("./flurry-engine").then(({ runFlurry }) => {
      if (!live || !canvas.current) return;
      handle.current = runFlurry(
        canvas.current,
        {
          onDone: () => live && finish(),
        },
        { intensity: intensity.current },
      );
    });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => {
      live = false;
      window.removeEventListener("keydown", onKey);
      handle.current?.stop();
      handle.current = null;
    };
  }, [running, run, finish]);

  if (!running) return null;
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[45] h-dvh print:hidden"
      >
        <canvas ref={canvas} className="absolute bottom-0 left-0" />
      </div>
      <button
        type="button"
        onClick={() => {
          store.set(localStorage, OFF_KEY, "off");
          finish();
        }}
        className="fixed bottom-4 start-4 z-[46] inline-flex animate-pop-in items-center gap-2 rounded-full border border-biscuit/70 bg-ivory/90 px-4 py-2 text-sm font-medium text-cocoa shadow-lift backdrop-blur transition-colors hover:bg-ivory focus-visible:outline-2 focus-visible:outline-burgundy print:hidden"
      >
        <X aria-hidden className="size-4" />
        {t.delight.flurryOff}
      </button>
    </>
  );
}
