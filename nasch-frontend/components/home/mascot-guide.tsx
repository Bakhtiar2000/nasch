"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isRaining } from "@/components/delight/cocoa-flurry";
import { Mascot, type MascotMood } from "@/components/delight/mascot";
import { stretchOf, tugRope } from "@/components/delight/rain-rope";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Behind, InFront } from "./coco-fx";
import {
  COCO,
  REACH,
  SIZE,
  durationOf,
  stepAt,
  trailOf,
  type Burst,
  type Frame,
  type Fx,
  type Pose as MovePose,
  type Pt,
} from "./coco-moves";
import { decide, inView, type At, type Box, type View } from "./guide-path";

/**
 * Coco guides the home page (D-107, D-112). He starts sitting beside the wordmark,
 * swinging his feet and looking down. When a card shows he jumps onto it and
 * points at it; left alone for five seconds he runs to the next card in the
 * row; as the page scrolls he jumps down to the card below, and on to the
 * next one ahead before his card slips under the header; after the last card
 * he takes the footer's spot. He never goes back up: when the visitor scrolls
 * up he waits on his card until they return. The rules are in guide-path.ts.
 *
 * So his pointing is not missed, each card he lands on gets a nudge: a gold
 * ring pulses round it, he hops, and a bubble says "Try this one!". Left alone
 * with nowhere to run he nudges twice more, and once again whenever the
 * visitor comes back to him.
 *
 * Along a row he swings across on a vine; down the page he tucks up and
 * drops, a dashed line behind him, and lands in a flutter of leaves. The
 * moves are in coco-moves.ts, what they leave about in coco-fx.tsx.
 *
 * He is fixed to the viewport and follows the spot he stands on every frame,
 * so carousels, late images and streamed sections move him with them. A tap
 * makes him happy. On the last card of a row, wherever it is on screen, he
 * leaps up to the rain rope, pulls it and drops back (once per browser, the
 * visitor's own pulls aside, D-114). He is decoration: hidden
 * from assistive technology and never focusable. With reduced motion he does
 * not travel or hop; he reappears at each new spot and the ring only fades.
 */

type Spot =
  | { kind: "seat" }
  | { kind: "card"; el: Element }
  | { kind: "footer" }
  | { kind: "rope" };
type Pose = "sit" | "point" | "wave" | "run" | "jump";
type P = { x: number; y: number };

/** Where his soles meet what he stands on, as a share of the art's height (viewBox 0 0 120 132). */
const SOLE = 125 / 132;
/** Sitting, he rests on the edge and his legs hang below it. */
const SEAT = 116 / 132;
/** After landing, the trail fades and the leaves flutter, this long. */
const TRAIL_FADE_MS = 500;
const BURST_MS = 650;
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

const MOOD: Record<MovePose, Pose> = { side: "run", down: "jump", up: "jump" };

/** The rain rope (D-114): he grabs it, waits a beat, pulls, lets go. */
const GRAB_MS = 200;
const PULL_MS = 750;
/** How hard he pulls (0..1): a shower. */
const PULL = 0.4;
/** Set once he has pulled it in this browser: he does it only once. */
const PULLED_KEY = "nasch.rope.coco";
let pulledNow = false;
const cocoPulled = () => {
  if (pulledNow) return true;
  try {
    return localStorage.getItem(PULLED_KEY) === "1";
  } catch {
    return false;
  }
};
const markPulled = () => {
  pulledNow = true;
  try {
    localStorage.setItem(PULLED_KEY, "1");
  } catch {
    /* remembered for this page only */
  }
};
const ease = (k: number) => 0.5 - Math.cos(Math.PI * k) / 2;

/** What is drawn round him this frame, in mascot units. */
type Drawn = {
  fx: Fx;
  trail?: { points: Pt[]; opacity: number };
  leaves?: Burst;
};

const header = () => document.querySelector("header.site-header");

function seatPoint(size: number): P | null {
  const row = document.querySelector('[data-guide-seat="logo"]');
  const logo = row?.querySelector("a");
  if (!row || !logo) return null;
  const r = row.getBoundingClientRect();
  return { x: logo.getBoundingClientRect().right + 6 + size / 2, y: r.bottom };
}

function footerPoint(): P | null {
  const el = document.querySelector('[data-guide-seat="footer"]');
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

/** Hanging from the rope's handle by his raised hand. */
function ropePoint(size: number): P | null {
  const el = document.querySelector("[data-rope-handle]");
  const r = el?.getBoundingClientRect();
  if (!r?.width) return null;
  // The handle's knob is 13px down its button (rain-rope.tsx).
  return { x: (r.left + r.right) / 2, y: r.top + 13 + (REACH * size) / SIZE };
}

/** No other card of his row, wholly on screen, to his right. */
function lastInRow(boxes: Box[], i: number, width: number) {
  const me = boxes[i];
  return !boxes.some(
    (b, j) =>
      j !== i &&
      b.group === me.group &&
      Math.abs(b.top - me.top) < 8 &&
      b.left > me.left &&
      b.right <= width,
  );
}

function pointOf(s: Spot, size: number): P | null {
  if (s.kind === "seat") return seatPoint(size);
  if (s.kind === "footer") return footerPoint();
  if (s.kind === "rope") return ropePoint(size);
  return cardPoint(s.el, size);
}

/** The home page's cards, in document order, grouped by the list they sit in. */
function measure(): { els: Element[]; boxes: Box[] } {
  const lists = new Map<Element | null, number>();
  const els: Element[] = [];
  const boxes: Box[] = [];
  for (const el of document.querySelectorAll("main [data-guide-card]")) {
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

export function MascotGuide() {
  const size = useSize();
  const sizeRef = useRef(size);
  const root = useRef<HTMLDivElement>(null);
  /** Turns and squashes from the move, about the move's pivot. */
  const body = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLSpanElement | null>(null);
  const [pose, setPose] = useState<Pose>("sit");
  const [flip, setFlip] = useState(false);
  const [front, setFront] = useState(true);
  const [happy, setHappy] = useState(false);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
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
      setDrawn(null);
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
    document.documentElement.dataset.mascotGuide = "";

    let at: Spot = { kind: "seat" };
    type Trip = {
      from: Spot;
      to: Spot;
      start: P;
      t0: number;
      dur: number;
      pose: MovePose;
    };
    let move: Trip | null = null;
    /** The trip just finished: its trail fades and its landing puff plays. */
    let after: (Trip & { end: number }) | null = null;
    let drawing = false;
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
    /** Pulling the rope: since when, and the card he drops back to. */
    let pull: { t0: number; back: Spot } | null = null;
    let shownPose: Pose = "sit";
    let shownFlip = false;
    const show = (p: Pose, f: boolean) => {
      if (p !== shownPose) setPose((shownPose = p));
      if (f !== shownFlip) setFlip((shownFlip = f));
    };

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
      if (move && move.to === to) after = { ...move, end: now };
      const from = move?.from;
      move = null;
      at = to;
      quietSince = now;
      settleUntil = now + SETTLE_MS;
      show(
        to.kind === "seat"
          ? "sit"
          : to.kind === "footer"
            ? "wave"
            : to.kind === "rope"
              ? "run"
              : "point",
        false,
      );
      setFront(to.kind === "seat" || to.kind === "rope");
      if (to.kind === "rope") {
        // Hanging on by one hand: no squash, no nudge.
        pull = { t0: now + GRAB_MS, back: from ?? { kind: "footer" } };
        return;
      }
      // In the footer his card (D-113) speaks for him: CSS shows it now.
      document.documentElement.dataset.mascotGuide =
        to.kind === "footer" ? "footer" : "";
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

    const go = (to: Spot, which: MovePose, now: number) => {
      const size = sizeRef.current;
      const a = pointOf(at, size);
      const b = pointOf(to, size);
      if (!a || !b || reduced) return land(to, now);
      // In mascot units, so every mascot moves the same at any size.
      const u = SIZE / size;
      const dist = Math.hypot(b.x - a.x, b.y - a.y) * u;
      move = {
        from: at,
        to,
        start: a,
        t0: now,
        dur: durationOf(which, dist),
        pose: which,
      };
      after = null;
      show(MOOD[which], b.x < a.x - 0.5);
      setSay(null);
      // Over the header while leaving or reaching his seat in it.
      setFront(
        at.kind === "seat" ||
          to.kind === "seat" ||
          at.kind === "rope" ||
          to.kind === "rope",
      );
    };

    /**
     * On the last card of his row, with the rope on screen, not raining, and
     * he has never pulled it in this browser (the visitor's pulls do not count):
     * go, from anywhere on screen (owner's call, 2027-01-02).
     */
    const tryRope = (now: number, boxes: Box[], i: number, v: View) => {
      if (
        reduced ||
        at.kind !== "card" ||
        nudges < 1 ||
        now - lastNudge < SAY_MS ||
        !inView(boxes[i], v) ||
        !lastInRow(boxes, i, v.width) ||
        isRaining() ||
        cocoPulled()
      )
        return false;
      const size = sizeRef.current;
      const r = ropePoint(size);
      const me = pointOf(at, size);
      if (!r || !me) return false;
      if (r.x < 0 || r.x > v.width) return false;
      // The rope hangs above him (he leaps up) or, with his row just under
      // the header, beside and below him (he drops onto it).
      const dy = me.y - r.y;
      markPulled();
      go({ kind: "rope" }, dy > 0 ? "up" : "down", now);
      return true;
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
      // On the rope he is busy (look is not called then).
      if (at.kind === "rope") return;
      const here: At =
        at.kind === "card" ? { kind: "card", index: els.indexOf(at.el) } : at;
      const idle = now - quietSince >= IDLE_MS;
      if (
        here.kind === "card" &&
        here.index !== -1 &&
        tryRope(now, boxes, here.index, v)
      )
        return;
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
        go(
          { kind: "card", el: els[next.index] },
          next.run ? "side" : "down",
          now,
        );
      else go(next, "down", now);
    };

    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const size = sizeRef.current;
      const h = (size * 132) / 120;
      const u = SIZE / size;
      const unit = (q: P) => ({ x: q.x * u, y: q.y * u });
      let p: P | null;
      let sole = SOLE;
      let f: Frame | null = null;
      let next: Drawn | null = null;
      if (move) {
        const m = move;
        const k = Math.min(1, (now - m.t0) / m.dur);
        // Off the rope he drops from where he let go, not where it springs to.
        const a =
          (m.from.kind === "rope" ? null : pointOf(m.from, size)) ?? m.start;
        const b = pointOf(m.to, size);
        if (!b) {
          // Where he was going went away (a section re-rendered): stay put,
          // or, off the rope, make for the footer.
          land(m.from.kind === "rope" ? { kind: "footer" } : m.from, now);
          p = a;
        } else {
          const st = stepAt(m.pose, k, unit(a), unit(b));
          f = st.frame;
          p = { x: f.x / u, y: f.y / u };
          show(MOOD[f.pose], st.flip);
          const keep = COCO[m.pose].trail;
          next = {
            fx: st.fx,
            trail: keep
              ? {
                  points: trailOf(
                    m.pose,
                    unit(a),
                    unit(b),
                    Math.max(0, k - keep / m.dur),
                    k,
                  ),
                  opacity: 1,
                }
              : undefined,
          };
          if (k >= 1) land(m.to, now);
        }
      } else {
        p = pointOf(at, size);
        if (at.kind === "rope" && pull) {
          // Pull the rope down, hanging on, then let go and drop back.
          const k = (now - pull.t0) / PULL_MS;
          if (k >= 1) {
            const back = pull.back;
            pull = null;
            tugRope({ release: PULL });
            go(back, "down", now);
          } else if (k > 0) tugRope({ by: stretchOf(PULL) * ease(k) });
        }
        if (at.kind === "seat") sole = SEAT;
      }

      // Just landed: the trail fades and the leaves flutter.
      const since = after ? now - after.end : Infinity;
      if (!next && after && since < Math.max(TRAIL_FADE_MS, BURST_MS) && p) {
        const a =
          (after.from.kind === "rope" ? null : pointOf(after.from, size)) ??
          after.start;
        const here = unit(p);
        const d = COCO[after.pose];
        next = {
          fx: {},
          trail:
            d.trail && since < TRAIL_FADE_MS
              ? {
                  points: trailOf(
                    after.pose,
                    unit(a),
                    here,
                    Math.max(0, 1 - d.trail / after.dur),
                    1,
                  ),
                  opacity: 1 - since / TRAIL_FADE_MS,
                }
              : undefined,
          leaves:
            d.leaves && since < BURST_MS
              ? { ...here, p: since / BURST_MS }
              : undefined,
        };
      } else if (!next) after = null;
      if (next || drawing) {
        drawing = !!next;
        setDrawn(next);
      }

      // The move's turn and squash, about its pivot.
      const bd = body.current;
      if (bd) {
        bd.style.transform = f
          ? `rotate(${f.rot}deg) scale(${f.sx}, ${f.sy})`
          : "";
        bd.style.transformOrigin = f
          ? `${f.pivot.px * 100}% ${f.pivot.py * 100}%`
          : "";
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

      if (!move && at.kind !== "rope" && now - lastLook > LOOK_MS) look(now);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      delete document.documentElement.dataset.mascotGuide;
    };
  }, []);

  const mood: MascotMood = happy ? "happy" : pose;
  const layer = front ? "z-[45]" : "z-30";
  return (
    <div aria-hidden className="print:hidden">
      {nudged ? (
        <span key={nudged} ref={ring} className="guide-ring invisible z-30" />
      ) : null}
      <svg
        className={cn(
          "pointer-events-none fixed inset-0 size-full overflow-visible",
          layer,
        )}
      >
        {drawn ? (
          <g transform={`scale(${size / SIZE})`}>
            <Behind fx={drawn.fx} trail={drawn.trail} />
          </g>
        ) : null}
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
        <div ref={body}>
          <div ref={art} className="origin-bottom">
            <div className={flip ? "-scale-x-100" : undefined}>
              <Mascot
                mood={mood}
                size={size}
                say={
                  !happy && pose === "point" ? (say ?? undefined) : undefined
                }
                sayAt="left"
              />
            </div>
          </div>
        </div>
      </div>
      {drawn?.leaves ? (
        <svg
          className={cn(
            "pointer-events-none fixed inset-0 size-full overflow-visible",
            layer,
          )}
        >
          <g transform={`scale(${size / SIZE})`}>
            <InFront leaves={drawn.leaves} />
          </g>
        </svg>
      ) : null}
    </div>
  );
}
