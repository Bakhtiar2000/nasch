/**
 * Cocoa flurry: chocolate shavings fall, pile up along the bottom of the
 * window, rest there a moment, then melt away.
 *
 * A self-contained canvas toy. It draws only; it never reads the page, and it
 * removes nothing but its own frames. Loaded on demand (cocoa-flurry.tsx).
 */
import { siteConfig } from "@/site.config";

export interface FlurryCallbacks {
  /** Everything has melted away; the canvas can go. */
  onDone(): void;
}

type Kind = "curl" | "chip" | "square" | "flake";
interface Piece {
  x: number;
  y: number;
  vy: number;
  drift: number;
  sway: number;
  swayF: number;
  phase: number;
  rot: number;
  vr: number;
  size: number;
  kind: Kind;
  color: string;
}
interface Speck {
  x: number;
  h: number;
  r: number;
  color: string;
}
// ── colours, all from the brand palette ────────────────────────────────────
function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${m(r1, r2)},${m(g1, g2)},${m(b1, b2)})`;
}
const C = siteConfig.brand.colors;
const PAL = {
  dark: mix(C.cocoa, "#000000", 0.25),
  cocoa: mix(C.cocoa, "#000000", 0),
  milk: mix(C.cocoa, C.caramel, 0.45),
  caramel: mix(C.caramel, "#000000", 0),
  white: mix(C.ivory, C.biscuit, 0.35),
  whiteLight: mix(C.ivory, "#ffffff", 0.5),
  gold: mix(C.gold, "#000000", 0),
  goldDark: mix(C.gold, C.cocoa, 0.35),
  burgundy: mix(C.burgundy, "#000000", 0),
};
const PIECE_COLORS = [
  PAL.dark,
  PAL.dark,
  PAL.cocoa,
  PAL.milk,
  PAL.milk,
  PAL.white,
  PAL.caramel,
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;

// ── timings (seconds) ──────────────────────────────────────────────────────
/** How long it rains for a pull of strength p (0..1): a tug 6 s, a full pull 14 s. */
const fallFor = (p: number) => 6 + 8 * p;
const MAX_FALL = 24;
const BIN = 4;

export interface FlurryHandle {
  stop(): void;
  /** Heavier and longer rain while it is still falling; false once it has stopped falling. */
  boost(strength: number): boolean;
}

/**
 * `intensity` is how hard the rope was pulled, 0..1 (the default is the
 * classic shower): it sets how thick and how long the chocolate falls.
 */
export function runFlurry(
  canvas: HTMLCanvasElement,
  cb: FlurryCallbacks,
  opts: { intensity?: number } = {},
): FlurryHandle {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    cb.onDone();
    return { stop() {}, boost: () => false };
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const small = W < 640;
  const n = Math.ceil(W / BIN) + 2;
  const heap = new Float32Array(n);
  const heapMax = clamp(H * 0.1, 36, 72);
  const pieces: Piece[] = [];
  const specks: Speck[] = [];
  let spawnDebt = 0;
  let power = clamp(opts.intensity ?? 0.5, 0.1, 1);
  let fallEnd = fallFor(power);

  type Phase = "fall" | "settle" | "rest" | "melt";
  let phase: Phase = "fall";
  let t = 0; // seconds in this run
  let pt = 0; // seconds in this phase
  let alpha = 1;
  let raf = 0;
  let last = performance.now();
  let stopped = false;

  const go = (p: Phase) => {
    phase = p;
    pt = 0;
  };

  // ── the pile ─────────────────────────────────────────────────────────────
  const deposit = (x: number, amount: number, color: string) => {
    const i = clamp(Math.floor(x / BIN), 1, n - 2);
    if (heap[i] >= heapMax) return;
    heap[i] += amount * 0.5;
    heap[i - 1] += amount * 0.25;
    heap[i + 1] += amount * 0.25;
    if (specks.length < 900 && Math.random() < 0.7)
      specks.push({
        x: x + rand(-2, 2),
        h: heap[i] - rand(0, 2),
        r: rand(0.8, 1.8),
        color,
      });
  };
  const relax = () => {
    for (let pass = 0; pass < 2; pass++)
      for (let i = 1; i < n - 1; i++) {
        const d = heap[i] - heap[i + 1];
        if (Math.abs(d) > 2.2) {
          const m = (Math.abs(d) - 2.2) * 0.25 * Math.sign(d);
          heap[i] -= m;
          heap[i + 1] += m;
        }
      }
  };
  const heapAt = (x: number) => heap[clamp(Math.floor(x / BIN), 0, n - 1)];
  // ── falling pieces ───────────────────────────────────────────────────────
  const spawn = () => {
    const kinds: Kind[] = [
      "curl",
      "curl",
      "curl",
      "chip",
      "chip",
      "square",
      "flake",
    ];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    pieces.push({
      x: rand(-20, W + 20),
      y: rand(-40, -10),
      vy: rand(38, 78) * (kind === "flake" ? 0.7 : 1),
      drift: rand(-8, 8),
      sway: rand(10, 28),
      swayF: rand(0.6, 1.6),
      phase: rand(0, Math.PI * 2),
      rot: rand(0, Math.PI * 2),
      vr: rand(-2.4, 2.4),
      size: kind === "flake" ? rand(2.5, 4) : rand(4, small ? 7 : 9),
      kind,
      color:
        kind === "flake"
          ? PAL.gold
          : PIECE_COLORS[Math.floor(Math.random() * PIECE_COLORS.length)],
    });
  };

  const drawPiece = (p: Piece) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    const s = p.size;
    switch (p.kind) {
      case "curl":
        // A chocolate shaving: a curled ribbon.
        ctx.lineCap = "round";
        ctx.lineWidth = Math.max(1.4, s * 0.38);
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.62, 0.2, Math.PI * 1.35);
        ctx.stroke();
        break;
      case "chip":
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.75);
        ctx.quadraticCurveTo(s * 0.7, s * 0.25, 0, s * 0.5);
        ctx.quadraticCurveTo(-s * 0.7, s * 0.25, 0, -s * 0.75);
        ctx.fill();
        break;
      case "square":
        ctx.beginPath();
        ctx.roundRect(-s * 0.5, -s * 0.5, s, s, s * 0.18);
        ctx.fill();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = "#fff";
        ctx.fillRect(-s * 0.35, -s * 0.35, s * 0.3, s * 0.08);
        break;
      case "flake":
        ctx.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(t * 6 + p.phase));
        ctx.fillRect(-s * 0.5, -s * 0.2, s, s * 0.4);
        break;
    }
    ctx.restore();
  };

  // ── drawing ──────────────────────────────────────────────────────────────
  const drawHeap = () => {
    let any = false;
    for (let i = 0; i < n; i++)
      if (heap[i] > 0.3) {
        any = true;
        break;
      }
    if (!any) return;
    const g = ctx.createLinearGradient(0, H - heapMax, 0, H);
    g.addColorStop(0, PAL.milk);
    g.addColorStop(1, PAL.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let i = 0; i < n; i++) ctx.lineTo(i * BIN, H - heap[i]);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    // Glossy top line, like tempered chocolate.
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const y = H - heap[i] + 1.2;
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * BIN, y);
    }
    ctx.stroke();
    for (const s of specks) {
      if (s.h > heapAt(s.x) || s.h < 1) continue;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, H - s.h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // ── the loop ─────────────────────────────────────────────────────────────
  const frame = (now: number) => {
    if (stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    pt += dt;

    if (phase === "fall") {
      const rate =
        (small ? 26 : 46) *
        (0.3 + 1.4 * power) *
        ease(t / 2) *
        (1 - ease((t - fallEnd + 2) / 2) * 0.8);
      spawnDebt += rate * dt;
      while (spawnDebt >= 1 && pieces.length < 260 + 260 * power) {
        spawn();
        spawnDebt -= 1;
      }
      if (t > fallEnd) go("settle");
    }

    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.y += p.vy * dt;
      p.x += (p.drift + Math.sin(t * p.swayF + p.phase) * p.sway) * dt;
      p.rot += p.vr * dt;
      if (p.y + p.size * 0.3 >= H - heapAt(p.x)) {
        if (p.x > 0 && p.x < W)
          deposit(p.x, p.size * (p.kind === "flake" ? 0.15 : 0.32), p.color);
        pieces.splice(i, 1);
      } else if (p.y > H + 20) pieces.splice(i, 1);
    }
    relax();

    if (phase === "settle" && (pieces.length === 0 || pt > 4)) {
      pieces.length = 0;
      go("rest");
    }
    if (phase === "rest" && pt > 1.6) go("melt");
    if (phase === "melt") {
      // The pile sinks into the floor as it fades.
      const k = ease(pt / 2.2);
      alpha = 1 - k;
      for (let i = 0; i < n; i++) heap[i] *= 1 - dt * 1.2;
      if (pt > 2.2) {
        stopped = true;
        ctx.clearRect(0, 0, W, H);
        cb.onDone();
        return;
      }
    }

    // ── draw ──
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = alpha;
    for (const p of pieces) drawPiece(p);
    ctx.globalAlpha = alpha;
    drawHeap();
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, W, H);
    },
    boost(strength: number) {
      if (stopped || phase !== "fall") return false;
      const s = clamp(strength, 0.1, 1);
      power = Math.min(1.6, power + s * 0.7);
      fallEnd = Math.min(MAX_FALL, Math.max(fallEnd, t + fallFor(s)));
      return true;
    },
  };
}
