"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Mascot, type MascotMood } from "@/components/delight/mascot";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { decide, inView, type At, type Box, type View } from "./chunk-path";

/**
 * Chunk guides the home page (D-107). He starts sitting beside the wordmark,
 * swinging his feet and looking down. When a card shows he jumps onto it and
 * points at it; left alone for five seconds he runs to the next card in the
 * row; as the page scrolls he jumps down to the card below, and on to the
 * next one ahead before his card slips under the header; after the last card
 * he takes the footer's spot. He never goes back up: when the visitor scrolls
 * up he waits on his card until they return. The rules are in chunk-path.ts.
 *
 * So his pointing is not missed, each card he lands on gets a nudge: a gold
 * ring pulses round it, he hops, and a bubble says "Try this one!". Left alone
 * with nowhere to run he nudges twice more, and once again whenever the
 * visitor comes back to him.
 *
 * He is fixed to the viewport and follows the spot he stands on every frame,
 * so carousels, late images and streamed sections move him with them. A tap
 * makes him happy; the chocolate rain leaves him be. He is decoration: hidden
 * from assistive technology and never focusable. With reduced motion he does
 * not travel or hop; he reappears at each new spot and the ring only fades.
 */

type Spot =
  { kind: "seat" } | { kind: "card"; el: Element } | { kind: "footer" };
type Pose = "sit" | "point" | "wave" | "run" | "jump";
type P = { x: number; y: number };

/** Where his soles meet what he stands on, as a share of the art's height (viewBox 0 0 120 132). */
const SOLE = 125 / 132;
/** Sitting, the seat of his foil rests on the edge and his legs hang below it. */
const SEAT = 116 / 132;
/** How long a stretch of his path the dashed trail keeps behind him. */
const TAIL_MS = 600;
const IDLE_MS = 5000;
const LOOK_MS = 140;
/** After landing he catches his breath before looking around again. */
const SETTLE_MS = 350;
/** A nudge's bubble stays this long; a repeat nudge waits at least NUDGE_MS. */
const SAY_MS = 2600;
const NUDGE_MS = 8000;
/** Nudges per card before he lets the visitor be (landing included). */
const NUDGES = 3;
/** The ring stands this far outside the card. */
const RING = 6;

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
const ease = (k: number) => 0.5 - Math.cos(Math.PI * k) / 2;

const header = () => document.querySelector("header.site-header");

function seatPoint(size: number): P | null {
  const row = document.querySelector('[data-chunk-seat="logo"]');
  const logo = row?.querySelector("a");
  if (!row || !logo) return null;
  const r = row.getBoundingClientRect();
  return { x: logo.getBoundingClientRect().right + 6 + size / 2, y: r.bottom };
}

function footerPoint(): P | null {
  const el = document.querySelector('[data-chunk-seat="footer"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: (r.left + r.right) / 2, y: r.bottom };
}

/** He stands near the right end of a card's top edge, pointing back across it. */
function cardPoint(el: Element, size: number): P | null {
  if (!el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (!r.width) return null;
  return {
    x: r.right - Math.max(size * 0.6, Math.min(r.width * 0.2, 56)),
    y: r.top,
  };
}

/** The card's corner rounding: on the card itself, or on its first child. */
function radiusOf(el: Element) {
  const own = getComputedStyle(el).borderTopLeftRadius;
  const child = el.firstElementChild;
  const r = parseFloat(
    own !== "0px" || !child ? own : getComputedStyle(child).borderTopLeftRadius,
  );
  return `${(r || 0) + RING}px`;
}

function pointOf(s: Spot, size: number): P | null {
  if (s.kind === "seat") return seatPoint(size);
  if (s.kind === "footer") return footerPoint();
  return cardPoint(s.el, size);
}

/** The home page's cards, in document order, grouped by the list they sit in. */
function measure(): { els: Element[]; boxes: Box[] } {
  const lists = new Map<Element | null, number>();
  const els: Element[] = [];
  const boxes: Box[] = [];
  for (const el of document.querySelectorAll("main [data-chunk-card]")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const list = el.parentElement;
    if (!lists.has(list)) lists.set(list, lists.size);
    els.push(el);
    boxes.push({
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      group: lists.get(list)!,
    });
  }
  return { els, boxes };
}

function useSize() {
  const [size, setSize] = useState(54);
  useEffect(() => {
    const mq = matchMedia("(min-width: 640px)");
    const on = () => setSize(mq.matches ? 54 : 44);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return size;
}

export function ChunkGuide() {
  const size = useSize();
  const sizeRef = useRef(size);
  const root = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const fade = useRef<SVGLinearGradientElement>(null);
  const ring = useRef<HTMLSpanElement | null>(null);
  const [pose, setPose] = useState<Pose>("sit");
  const [flip, setFlip] = useState(false);
  const [front, setFront] = useState(true);
  const [happy, setHappy] = useState(false);
  const [landed, setLanded] = useState(0);
  /** Each nudge replays the ring (a fresh key restarts its animation). */
  const [nudged, setNudged] = useState(0);
  const [say, setSay] = useState<string | null>(null);

  useEffect(() => {
    sizeRef.current = size;
  }, [size]);

  // cacheComponents keeps a page left behind alive but hidden (<Activity>):
  // put him back on his seat on hide, so a return starts him afresh.
  useLayoutEffect(
    () => () => {
      setPose("sit");
      setFlip(false);
      setFront(true);
      setHappy(false);
      setSay(null);
      setNudged(0);
    },
    [],
  );

  useEffect(() => {
    if (!say) return;
    const id = setTimeout(() => setSay(null), SAY_MS);
    return () => clearTimeout(id);
  }, [say]);

  useEffect(() => {
    if (!happy) return;
    const id = setTimeout(() => setHappy(false), 2200);
    return () => clearTimeout(id);
  }, [happy]);

  useEffect(() => {
    const el = root.current;
    // Not under automation: a moving figure over the cards would take test
    // clicks meant for them (the chocolate rain skips it too).
    if (!el || navigator.webdriver) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.chunkGuide = "";

    let at: Spot = { kind: "seat" };
    let move: {
      from: Spot;
      to: Spot;
      start: P;
      t0: number;
      dur: number;
      arc: number;
      run: boolean;
    } | null = null;
    let lastY = scrollY;
    let quietSince = performance.now();
    let lastLook = 0;
    let settleUntil = 0;
    let nudges = 0;
    let lastNudge = 0;
    let lines = 0;
    /** Whether the visitor could see his card at the last look. */
    let seen = true;
    let radius = "0px";
    /** His path, in page pixels (so a scroll mid-jump does not bend it), with
     *  the time and the distance travelled at each point. */
    const trail: { x: number; y: number; t: number; d: number }[] = [];
    let travelled = 0;

    // Point the visitor at his card: ring, hop and a line.
    const nudge = (now: number) => {
      if (at.kind !== "card") return;
      nudges += 1;
      lastNudge = now;
      radius = radiusOf(at.el);
      setNudged((n) => n + 1);
      const said = t.delight.mascotPoint;
      setSay(said[lines++ % said.length]);
      if (!reduced)
        art.current?.animate(
          [
            { transform: "none" },
            { transform: "translateY(-22%)", offset: 0.3 },
            { transform: "none", offset: 0.55 },
            { transform: "translateY(-10%)", offset: 0.75 },
            { transform: "none" },
          ],
          { duration: 700, easing: "ease-out", delay: 380 },
        );
    };

    const land = (to: Spot, now: number) => {
      move = null;
      at = to;
      quietSince = now;
      settleUntil = now + SETTLE_MS;
      setPose(
        to.kind === "seat" ? "sit" : to.kind === "footer" ? "wave" : "point",
      );
      setFlip(false);
      setFront(to.kind === "seat");
      setLanded((n) => n + 1);
      setSay(null);
      nudges = 0;
      seen = true;
      if (to.kind === "card") nudge(now);
      art.current?.animate(
        reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { transform: "scale(1.16, 0.8)" },
              { transform: "scale(0.95, 1.06)", offset: 0.55 },
              { transform: "none" },
            ],
        {
          duration: reduced ? 250 : 380,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        },
      );
    };

    const go = (to: Spot, run: boolean, now: number) => {
      const size = sizeRef.current;
      const a = pointOf(at, size);
      const b = pointOf(to, size);
      if (!a || !b || reduced) return land(to, now);
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      move = {
        from: at,
        to,
        start: a,
        t0: now,
        dur: run
          ? clamp(dist / 0.42, 380, 1400)
          : clamp(420 + dist * 0.3, 520, 1100),
        arc: run
          ? Math.min(28, 10 + dist * 0.05)
          : clamp(40 + dist * 0.18, 60, 200),
        run,
      };
      setPose(run ? "run" : "jump");
      setSay(null);
      setFlip(b.x < a.x - 2);
      // Over the header while leaving or reaching his seat in it.
      setFront(at.kind === "seat" || to.kind === "seat");
    };

    const look = (now: number) => {
      lastLook = now;
      const y = scrollY;
      const dy = y - lastY;
      lastY = y;
      if (Math.abs(dy) > 2) quietSince = now;
      if (now < settleUntil) return;

      const size = sizeRef.current;
      const nav = header()?.getBoundingClientRect().bottom ?? 0;
      const v: View = {
        navBottom: nav,
        height: innerHeight,
        width: document.documentElement.clientWidth,
        reach: size * 1.1,
      };
      const { els, boxes } = measure();
      const foot = footerPoint();
      const here: At =
        at.kind === "card" ? { kind: "card", index: els.indexOf(at.el) } : at;
      const idle = now - quietSince >= IDLE_MS;
      const next = decide(here, boxes, v, {
        down: dy > 2,
        idle,
        footerShowing: !!foot && foot.y > nav + v.reach && foot.y < v.height,
      });
      if (!next) {
        if (here.kind !== "card" || here.index === -1) return;
        const showing = inView(boxes[here.index], v);
        // The visitor came back to him: point again.
        if (showing && !seen) {
          nudges = 0;
          nudge(now);
        } else if (
          showing &&
          idle &&
          nudges < NUDGES &&
          now - lastNudge >= NUDGE_MS
        )
          nudge(now);
        seen = showing;
        return;
      }
      if (next.kind === "card")
        go({ kind: "card", el: els[next.index] }, !!next.run, now);
      else go(next, false, now);
    };

    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const size = sizeRef.current;
      const h = (size * 132) / 120;
      let p: P | null;
      let sole = SOLE;
      if (move) {
        const m = move;
        const k = Math.min(1, (now - m.t0) / m.dur);
        const a = pointOf(m.from, size) ?? m.start;
        const b = pointOf(m.to, size);
        if (!b) {
          // Where he was going went away (a section re-rendered): stay put.
          land(m.from, now);
          p = a;
        } else {
          const e = m.run ? k : ease(k);
          p = {
            x: a.x + (b.x - a.x) * e,
            y: a.y + (b.y - a.y) * e - m.arc * 4 * e * (1 - e),
          };
          const q = { x: p.x + scrollX, y: p.y + scrollY };
          const last = trail.at(-1);
          if (last) travelled += Math.hypot(q.x - last.x, q.y - last.y);
          trail.push({ ...q, t: now, d: travelled });
          if (k >= 1) land(m.to, now);
        }
      } else {
        p = pointOf(at, size);
        if (at.kind === "seat") sole = SEAT;
      }

      // The ring follows his card; it shows only while he stands on it.
      const r = ring.current;
      if (r) {
        const box =
          !move && at.kind === "card" && at.el.isConnected
            ? at.el.getBoundingClientRect()
            : null;
        if (box) {
          r.style.transform = `translate3d(${box.left - RING}px, ${box.top - RING}px, 0)`;
          r.style.width = `${box.width + RING * 2}px`;
          r.style.height = `${box.height + RING * 2}px`;
          r.style.borderRadius = radius;
          r.style.visibility = "visible";
        } else r.style.visibility = "hidden";
      }

      if (p) {
        el.style.transform = `translate3d(${p.x - size / 2}px, ${p.y - h * sole}px, 0)`;
        el.style.visibility = "visible";
      } else el.style.visibility = "hidden";

      // The trail: a dashed line along the path his feet took, fading towards
      // its tail. Old points drop off, so after landing it shrinks into him.
      while (trail.length && trail[0].t < now - TAIL_MS) trail.shift();
      const ln = line.current;
      const g = fade.current;
      if (ln && g) {
        if (trail.length < 2) ln.setAttribute("points", "");
        else {
          const sx = scrollX;
          const sy = scrollY;
          ln.setAttribute(
            "points",
            trail
              .map((q) => `${(q.x - sx).toFixed(1)},${(q.y - sy).toFixed(1)}`)
              .join(" "),
          );
          // Dashes keep their place on the path as the tail drops points.
          ln.style.strokeDashoffset = String(trail[0].d);
          const [tail, head] = [trail[0], trail.at(-1)!];
          g.setAttribute("x1", String(tail.x - sx));
          g.setAttribute("y1", String(tail.y - sy));
          g.setAttribute("x2", String(head.x - sx));
          g.setAttribute("y2", String(head.y - sy));
        }
      }

      if (!move && now - lastLook > LOOK_MS) look(now);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      delete document.documentElement.dataset.chunkGuide;
    };
  }, []);

  const mood: MascotMood = happy ? "happy" : pose;
  const layer = front ? "z-[45]" : "z-30";
  return (
    <div aria-hidden className="print:hidden">
      {nudged ? (
        <span key={nudged} ref={ring} className="chunk-ring invisible z-30" />
      ) : null}
      <svg
        className={cn(
          "pointer-events-none fixed inset-0 size-full overflow-visible",
          layer,
        )}
      >
        <defs>
          <linearGradient
            ref={fade}
            id="chunk-trail-fade"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="var(--brand-caramel)" stopOpacity="0" />
            <stop
              offset="1"
              stopColor="var(--brand-caramel)"
              stopOpacity="0.85"
            />
          </linearGradient>
        </defs>
        <polyline
          ref={line}
          fill="none"
          stroke="url(#chunk-trail-fade)"
          strokeWidth="3"
          strokeDasharray="9 7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div
        ref={root}
        className={cn(
          "fixed left-0 top-0 cursor-pointer select-none [&_.mascot-art]:block",
          layer,
        )}
        style={{ width: size, visibility: "hidden" }}
        onClick={() => setHappy(true)}
      >
        {/* Facing the way he travels; the squash on landing plays on this. */}
        <div ref={art} className="origin-bottom">
          <div className={flip ? "-scale-x-100" : undefined}>
            <Mascot
              mood={mood}
              size={size}
              say={
                happy
                  ? undefined
                  : pose === "wave"
                    ? t.delight.mascotFooter
                    : pose === "point"
                      ? (say ?? undefined)
                      : undefined
              }
              sayAt="left"
            />
          </div>
        </div>
        {landed ? (
          <span
            key={landed}
            className="chunk-dust pointer-events-none absolute inset-x-0 bottom-0"
          >
            {DUST.map(([dx, dy, s], i) => (
              <i
                key={i}
                style={
                  {
                    "--dx": `${dx * size}px`,
                    "--dy": `${dy * size}px`,
                    "--s": `${s * size}px`,
                    animationDelay: `${i * 12}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Puffs of cocoa dust on landing: [x, y, size] as shares of his width. */
const DUST: [number, number, number][] = [
  [-0.85, -0.18, 0.16],
  [-0.6, -0.34, 0.12],
  [-0.4, -0.08, 0.1],
  [0.4, -0.1, 0.1],
  [0.62, -0.32, 0.13],
  [0.88, -0.16, 0.16],
  [-0.15, -0.4, 0.08],
  [0.18, -0.42, 0.08],
];
