/**
 * How Coco gets about on the home page (D-112): pure functions of time, no
 * DOM, so they can be tested. `mascot-guide.tsx` measures the page and draws
 * what they return.
 *
 * Everything is in mascot units: Coco is SIZE wide, y grows downward; the
 * guide scales to his size in pixels. His position is where his feet touch
 * down, before any rotation; `pivot` says which point of his art he turns
 * and squashes about. Moves are written going right; `stepAt` mirrors them
 * going left.
 */

export type Pt = { x: number; y: number };

/** The pose a move asks for: crossing sideways, going down, or leaping up. */
export type Pose = "side" | "down" | "up";

/** A point of the art as shares of its box (viewBox 0 0 120 132). */
export type Pivot = { px: number; py: number };

export type Frame = Pt & {
  rot: number;
  sx: number;
  sy: number;
  pivot: Pivot;
  pose: Pose;
};

/** A flutter of leaves; `p` runs 0 → 1 over its life. */
export type Burst = Pt & { p: number };

export type Fx = {
  /** The vine, from where it hangs to his hand. */
  vine?: { from: Pt; to: Pt };
};

type Step = { f: Pt & Partial<Omit<Frame, "x" | "y">>; fx?: Fx };

export type Move = {
  ms: number;
  run: (k: number, a: Pt, b: Pt) => Step;
  /** A dashed line along the path, keeping this many ms of it. */
  trail?: number;
  /** Leaves flutter when he arrives. */
  leaves?: boolean;
};

/** His width in mascot units; the art is 120 × 132. */
export const SIZE = 56;
export const HEIGHT = (SIZE * 132) / 120;
/** Where his soles are, as a share of the art's height. */
export const SOLE = 125 / 132;
export const FEET: Pivot = { px: 0.5, py: SOLE };
export const MID: Pivot = { px: 0.5, py: 0.55 };
/** His raised hand on the vine: art y ≈ 14. */
export const HAND: Pivot = { px: 0.5, py: 14 / 132 };
/** From his feet up to his raised hand. */
export const REACH = (SOLE - HAND.py) * HEIGHT;
/** The vine hangs from this far above the higher of his two hand holds. */
const RISE = 60;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
/** Where k sits between a and b, as 0..1. */
const seg = (k: number, a: number, b: number) => clamp01((k - a) / (b - a));
const ease = (k: number) => 0.5 - Math.cos(Math.PI * k) / 2;
/** Height of a jump's arc at k, negative = up. */
const arc = (k: number, h: number) => -h * 4 * k * (1 - k);
const deg = (r: number) => (r * 180) / Math.PI;

/**
 * Swinging from the vine, which hangs midway between his two hand holds:
 * his hand travels from one to the other about where it hangs.
 */
function pendulum(a: Pt, b: Pt) {
  const ha = { x: a.x, y: a.y - REACH };
  const hb = { x: b.x, y: b.y - REACH };
  const o = { x: (a.x + b.x) / 2, y: Math.min(ha.y, hb.y) - RISE };
  const ra = Math.hypot(ha.x - o.x, ha.y - o.y);
  const rb = Math.hypot(hb.x - o.x, hb.y - o.y);
  const from = Math.atan2(ha.x - o.x, ha.y - o.y);
  const to = Math.atan2(hb.x - o.x, hb.y - o.y);
  const hand = (u: number) => {
    const e = ease(u);
    const th = lerp(from, to, e);
    const r = lerp(ra, rb, e);
    return { th, x: o.x + r * Math.sin(th), y: o.y + r * Math.cos(th) };
  };
  return { o, ha, hb, hand };
}

/** How much his body lines up with the vine: in, hold, out. */
const lean = (u: number) => Math.min(1, u / 0.2, (1 - u) / 0.2);

export const COCO: Record<Pose, Move> = {
  /** Along a row: the vine drops, he swings across, it springs back up. */
  side: {
    ms: 1600,
    leaves: true,
    run: (k, a, b) => {
      const p = pendulum(a, b);
      if (k < 0.18) {
        const u = ease(seg(k, 0, 0.18));
        return {
          f: { x: a.x, y: a.y, sy: 1 - 0.08 * Math.sin(Math.PI * u) },
          fx: {
            vine: {
              from: p.o,
              to: { x: lerp(p.o.x, p.ha.x, u), y: lerp(p.o.y, p.ha.y, u) },
            },
          },
        };
      }
      if (k < 0.88) {
        const u = seg(k, 0.18, 0.88);
        const h = p.hand(u);
        return {
          f: {
            x: h.x,
            y: h.y + REACH,
            rot: -deg(h.th) * lean(u),
            pivot: HAND,
          },
          fx: { vine: { from: p.o, to: h } },
        };
      }
      const u = ease(seg(k, 0.88, 1));
      return {
        f: { x: b.x, y: b.y },
        fx: {
          vine: {
            from: p.o,
            to: { x: lerp(p.hb.x, p.o.x, u), y: lerp(p.hb.y, p.o.y, u) },
          },
        },
      };
    },
  },
  /** Down the page: he tucks up and drops, a dashed line behind him. */
  down: {
    ms: 900,
    trail: 600,
    leaves: true,
    run: (k, a, b) => {
      const e = ease(k);
      return {
        f: {
          x: lerp(a.x, b.x, e),
          y: lerp(a.y, b.y, e) + arc(e, 50),
          rot: -25 * Math.sin(Math.PI * k),
          pivot: MID,
        },
      };
    },
  },
  /**
   * Up to something he can grab (the rain rope, D-114): he springs up, rising
   * fast and easing in, so he reaches it from below without overshooting.
   */
  up: {
    ms: 650,
    run: (k, a, b) => {
      const rise = 1 - (1 - k) ** 2;
      return {
        f: {
          x: lerp(a.x, b.x, ease(k)),
          y: lerp(a.y, b.y, rise) + arc(k, 18),
          rot: 12 * Math.sin(Math.PI * k),
          sy: 1 + 0.06 * Math.sin(Math.PI * k),
          pivot: MID,
        },
      };
    },
  },
} satisfies Record<Pose, Move>;

/** The typical distance of each move, for durations. */
const BASE: Record<Pose, number> = { side: 200, down: 114, up: 120 };

/** How long a move takes over `dist` units: longer for longer, within reason. */
export function durationOf(which: Pose, dist: number) {
  const scale = Math.sqrt(dist / BASE[which]);
  return COCO[which].ms * Math.min(1.5, Math.max(0.7, scale));
}

const frame = (s: Step, pose: Pose): Frame => ({
  rot: 0,
  sx: 1,
  sy: 1,
  pivot: FEET,
  pose,
  ...s.f,
});

/**
 * One moment of a move from a to b, going either way: moves are written
 * going right, so going left they are worked out mirrored and turned back.
 */
export function stepAt(
  which: Pose,
  k: number,
  a: Pt,
  b: Pt,
): { frame: Frame; fx: Fx; flip: boolean } {
  const m = COCO[which];
  const flip = b.x < a.x - 0.5;
  if (!flip) {
    const s = m.run(k, a, b);
    return { frame: frame(s, which), fx: s.fx ?? {}, flip };
  }
  const mx = <T extends Pt>(p: T): T => ({ ...p, x: -p.x });
  const s = m.run(k, mx(a), mx(b));
  const f = frame(s, which);
  const vine = s.fx?.vine;
  return {
    frame: {
      ...f,
      x: -f.x,
      rot: -f.rot,
      pivot: { px: 1 - f.pivot.px, py: f.pivot.py },
    },
    fx: vine ? { vine: { from: mx(vine.from), to: mx(vine.to) } } : {},
    flip,
  };
}

const TRAIL_SAMPLES = 28;

/** Points along a move's path from `k0` to `k1`, for its trail. */
export function trailOf(
  which: Pose,
  a: Pt,
  b: Pt,
  k0: number,
  k1: number,
): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= TRAIL_SAMPLES; i++) {
    const f = stepAt(which, lerp(k0, k1, i / TRAIL_SAMPLES), a, b).frame;
    out.push({ x: f.x, y: f.y });
  }
  return out;
}
