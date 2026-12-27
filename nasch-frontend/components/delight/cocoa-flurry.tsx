"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Snowflake, X } from "lucide-react";
import { siteConfig } from "@/site.config";
import { t } from "@/lib/messages";

/** Start or stop from anywhere: `window.dispatchEvent(new CustomEvent(FLURRY, { detail: "start" }))`. */
const FLURRY = "nasch:flurry";
/** The overlay announces whether it is running, so the footer button can say the right thing. */
const FLURRY_STATE = "nasch:flurry-state";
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
  const [greet, setGreet] = useState<{ x: number; y: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<{ stop(): void } | null>(null);

  const finish = useCallback(() => {
    handle.current?.stop();
    handle.current = null;
    setGreet(null);
    setRunning(false);
  }, []);

  // Requests from the footer button (or anywhere else).
  useEffect(() => {
    if (!siteConfig.delight.cocoaFlurry) return;
    const on = (e: Event) => {
      const want = (e as CustomEvent<string>).detail;
      if (want === "start") setRunning(true);
      else finish();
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
      setRunning(true);
    }, 2800);
    return () => clearTimeout(timer);
  }, []);

  // Run the engine while the canvas is up; it is fetched only when needed.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(FLURRY_STATE, { detail: running }));
    if (!running) return;
    let live = true;
    void import("./flurry-engine").then(({ runFlurry }) => {
      if (!live || !canvas.current) return;
      handle.current = runFlurry(canvas.current, {
        onGreet: (at) => live && setGreet(at),
        onDone: () => live && finish(),
      });
    });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => {
      live = false;
      window.removeEventListener("keydown", onKey);
      handle.current?.stop();
      handle.current = null;
    };
  }, [running, finish]);

  if (!running) return null;
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[45] h-dvh print:hidden"
      >
        <canvas ref={canvas} className="absolute bottom-0 left-0" />
        {greet ? (
          <div
            className="absolute animate-pop-in"
            style={{ left: greet.x, top: greet.y }}
            title={t.delight.truffleman}
          >
            <div className="relative -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-2xl border border-biscuit/70 bg-ivory px-4 py-2 font-display text-lg italic text-cocoa shadow-lift">
              {t.delight.greeting}
              <span className="absolute left-1/2 top-full size-3 -translate-x-1/2 -translate-y-1.5 rotate-45 border-b border-r border-biscuit/70 bg-ivory" />
            </div>
          </div>
        ) : null}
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

/** Footer button: start the chocolate snow, or stop it while it falls. */
export function FlurryToggle() {
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setRunning(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(FLURRY_STATE, on);
    return () => window.removeEventListener(FLURRY_STATE, on);
  }, []);
  if (!siteConfig.delight.cocoaFlurry) return null;
  return (
    <button
      type="button"
      onClick={() => {
        // Asking for it again means they like it: let it greet later visits too.
        store.set(localStorage, OFF_KEY, running ? "off" : null);
        window.dispatchEvent(
          new CustomEvent(FLURRY, { detail: running ? "stop" : "start" }),
        );
      }}
      className="group inline-flex items-center gap-2 underline-offset-4 hover:text-ivory hover:underline"
    >
      <Snowflake
        aria-hidden
        className="size-4 text-gold transition-transform duration-700 ease-soft group-hover:rotate-180"
      />
      {running ? t.delight.flurryOff : t.delight.flurryOn}
    </button>
  );
}
