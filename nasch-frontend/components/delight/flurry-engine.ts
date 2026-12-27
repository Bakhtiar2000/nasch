/**
 * Cocoa flurry: chocolate shavings fall, pile up along the bottom of the
 * window, then two truffles roll through the pile like snowballs, stack up,
 * catch a white-chocolate head and dress up as a little snowman who waves.
 *
 * A self-contained canvas toy. It draws only; it never reads the page, and it
 * removes nothing but its own frames. Loaded on demand (cocoa-flurry.tsx).
 */
import { siteConfig } from "@/site.config";

export interface FlurryCallbacks {
  /** The snowman is dressed: where the top of his hat is, in CSS pixels. */
  onGreet(at: { x: number; y: number }): void;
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
interface Ball {
  x: number;
  y: number;
  r: number;
  angle: number;
  color: string;
  light: string;
  dust: string;
  squash: number;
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
  orange: mix(C.caramel, C.gold, 0.4),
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
const FALL = 10;
const BIN = 4;

export function runFlurry(
  canvas: HTMLCanvasElement,
  cb: FlurryCallbacks,
): { stop(): void } {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    cb.onDone();
    return { stop() {} };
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

  // The snowman stands on the right, clear of most content.
  const x0 = clamp(W * (small ? 0.72 : 0.84), 80, W - 70);
  const R1 = small ? 32 : 48;
  const R2 = R1 * 0.74;
  const R3 = R1 * 0.54;
  const bottom: Ball = {
    x: -20,
    y: H,
    r: 6,
    angle: 0,
    color: PAL.dark,
    light: PAL.cocoa,
    dust: PAL.milk,
    squash: 0,
  };
  const middle: Ball = {
    x: W + 20,
    y: H,
    r: 6,
    angle: 0,
    color: PAL.milk,
    light: PAL.caramel,
    dust: PAL.dark,
    squash: 0,
  };
  const head: Ball = {
    x: x0,
    y: -40,
    r: R3,
    angle: 0,
    color: PAL.white,
    light: PAL.whiteLight,
    dust: PAL.caramel,
    squash: 0,
  };
  let headVy = 0;
  let headBounced = 0;
  let massLeft = 0;
  let massRight = 0;
  let absorbedLeft = 0;
  let absorbedRight = 0;

  type Phase =
    | "fall"
    | "settle"
    | "roll1"
    | "roll2"
    | "hop"
    | "drop"
    | "dress"
    | "wave"
    | "melt";
  let phase: Phase = "fall";
  let t = 0; // seconds in this run
  let pt = 0; // seconds in this phase
  let alpha = 1;
  let greeted = false;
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
  const massBetween = (a: number, b: number) => {
    let m = 0;
    for (
      let i = Math.max(0, Math.floor(a / BIN));
      i < Math.min(n, Math.ceil(b / BIN));
      i++
    )
      m += heap[i];
    return m;
  };
  /** A rolling ball eats the pile under its front edge. */
  const absorb = (from: number, to: number) => {
    let m = 0;
    for (
      let i = Math.max(0, Math.floor(from / BIN));
      i < Math.min(n, Math.ceil(to / BIN));
      i++
    ) {
      m += heap[i];
      heap[i] = 0;
    }
    for (let k = specks.length - 1; k >= 0; k--)
      if (specks[k].x >= from && specks[k].x < to) specks.splice(k, 1);
    return m;
  };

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

  const drawBall = (b: Ball) => {
    if (b.r < 1) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(1 + b.squash, 1 - b.squash);
    const g = ctx.createRadialGradient(
      -b.r * 0.35,
      -b.r * 0.4,
      b.r * 0.1,
      0,
      0,
      b.r,
    );
    g.addColorStop(0, b.light);
    g.addColorStop(0.55, b.color);
    g.addColorStop(1, mix(C.cocoa, "#000000", 0.45));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    // Dusting that turns with the ball, so you can see it roll.
    ctx.rotate(b.angle);
    ctx.fillStyle = b.dust;
    for (let k = 0; k < 9; k++) {
      const a = k * 2.39996;
      const d = b.r * (0.25 + ((k * 37) % 60) / 100);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * d,
        Math.sin(a) * d,
        Math.max(0.8, b.r * 0.045),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  };

  /** Face, buttons, arms, scarf and hat; each part pops in on its own beat. */
  const drawDress = (k: number, wave: number) => {
    const pop = (start: number) => ease((k - start) / 0.25);
    const hx = head.x;
    const hy = head.y;
    const r = head.r;
    // Arms: wafer sticks out of the middle truffle.
    const arms = pop(0.6);
    if (arms > 0) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = PAL.caramel;
      ctx.lineWidth = small ? 3 : 4;
      const my = middle.y - middle.r * 0.15;
      const len = middle.r * 1.15 * arms;
      // Left arm rests; right arm waves.
      ctx.beginPath();
      ctx.moveTo(middle.x - middle.r * 0.8, my);
      ctx.lineTo(
        middle.x - middle.r * 0.8 - len * Math.cos(0.5),
        my - len * Math.sin(0.5) * 0.6,
      );
      ctx.stroke();
      const a = -0.9 + Math.sin(wave * 7) * 0.45;
      ctx.beginPath();
      ctx.moveTo(middle.x + middle.r * 0.8, my);
      ctx.lineTo(
        middle.x + middle.r * 0.8 + len * Math.cos(a),
        my + len * Math.sin(a),
      );
      ctx.stroke();
      ctx.restore();
    }
    // Buttons: gold-foil dots.
    const buttons = pop(0.4);
    if (buttons > 0) {
      ctx.fillStyle = PAL.gold;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(
          middle.x,
          middle.y - middle.r * 0.4 + i * middle.r * 0.4,
          middle.r * 0.09 * buttons,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    // Eyes and a smile of chocolate chips.
    const face = pop(0);
    if (face > 0) {
      ctx.fillStyle = PAL.dark;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          hx + sx * r * 0.32,
          hy - r * 0.15,
          r * 0.1 * face,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.3 + i * 0.1);
        ctx.beginPath();
        ctx.arc(
          hx + Math.cos(a) * r * 0.5,
          hy + Math.sin(a) * r * 0.42,
          r * 0.045 * face,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    // Nose: a sliver of candied orange peel.
    const nose = pop(0.2);
    if (nose > 0) {
      ctx.fillStyle = PAL.orange;
      ctx.beginPath();
      ctx.moveTo(hx, hy - r * 0.04);
      ctx.lineTo(hx + r * 0.62 * nose, hy + r * 0.06);
      ctx.lineTo(hx, hy + r * 0.16);
      ctx.closePath();
      ctx.fill();
    }
    // Scarf in burgundy, its tail swinging.
    const scarf = pop(0.8);
    if (scarf > 0) {
      const sy = hy + r * 0.85;
      ctx.fillStyle = PAL.burgundy;
      ctx.beginPath();
      ctx.roundRect(
        hx - r * 0.95 * scarf,
        sy - r * 0.18,
        r * 1.9 * scarf,
        r * 0.36,
        r * 0.18,
      );
      ctx.fill();
      ctx.save();
      ctx.translate(hx + r * 0.45, sy);
      ctx.rotate(0.15 + Math.sin(wave * 3) * 0.12);
      ctx.beginPath();
      ctx.roundRect(-r * 0.15, 0, r * 0.3, r * 0.95 * scarf, r * 0.1);
      ctx.fill();
      ctx.restore();
    }
    // Hat: a fluted gold praline cup, dropped on at a jaunty angle.
    const hat = pop(1.05);
    if (hat > 0) {
      ctx.save();
      const fall = (1 - hat) * 60;
      ctx.translate(hx + r * 0.05, hy - r * 0.78 - fall);
      ctx.rotate(-0.16);
      const w = r * 1.25;
      const h = r * 0.85;
      ctx.fillStyle = PAL.gold;
      ctx.beginPath();
      ctx.moveTo(-w * 0.62, 0);
      ctx.lineTo(w * 0.62, 0);
      ctx.lineTo(w * 0.42, -h);
      ctx.lineTo(-w * 0.42, -h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PAL.goldDark;
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo((i / 3) * w * 0.6, 0);
        ctx.lineTo((i / 3) * w * 0.4, -h);
        ctx.stroke();
      }
      ctx.fillStyle = PAL.goldDark;
      ctx.fillRect(-w * 0.7, -2, w * 1.4, 4);
      ctx.restore();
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
        (small ? 26 : 46) * ease(t / 2) * (1 - ease((t - FALL + 2) / 2) * 0.8);
      spawnDebt += rate * dt;
      while (spawnDebt >= 1 && pieces.length < 320) {
        spawn();
        spawnDebt -= 1;
      }
      if (t > FALL) go("settle");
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
      massLeft = Math.max(1, massBetween(0, x0));
      massRight = Math.max(1, massBetween(x0, W));
      bottom.y = H - bottom.r;
      go("roll1");
    }

    if (phase === "roll1") {
      // Roll in from the left, gathering the pile up to the snowman's spot.
      const speed = clamp(W / 3.2, 160, 520);
      const step = Math.min(speed * dt, x0 - bottom.x);
      bottom.x += step;
      absorbedLeft += absorb(0, bottom.x + bottom.r * 0.6);
      bottom.r = 6 + (R1 - 6) * clamp(absorbedLeft / massLeft, 0, 1) ** 0.6;
      bottom.angle += step / bottom.r;
      bottom.y = H - bottom.r;
      if (bottom.x >= x0 - 0.5) {
        bottom.r = R1;
        bottom.y = H - R1;
        middle.y = H - middle.r;
        go("roll2");
      }
    }

    if (phase === "roll2") {
      // The second rolls in from the right and stops beside the first.
      const stopAt = x0 + R1 + R2 + 2;
      const speed = clamp(W / 4, 140, 420);
      const step = Math.min(speed * dt, middle.x - stopAt);
      middle.x -= step;
      absorbedRight += absorb(middle.x - middle.r * 0.6, W + 40);
      middle.r = 6 + (R2 - 6) * clamp(absorbedRight / massRight, 0, 1) ** 0.6;
      middle.angle -= step / middle.r;
      middle.y = H - middle.r;
      if (middle.x <= stopAt + 0.5) {
        middle.r = R2;
        // Whatever crumbs are left melt into the floor.
        absorb(0, W + 40);
        go("hop");
      }
    }

    if (phase === "hop") {
      // A hop up onto the first truffle.
      const k = ease(pt / 0.55);
      const fromX = x0 + R1 + R2 + 2;
      const fromY = H - R2;
      const toY = H - R1 * 2 - R2 + R1 * 0.22;
      middle.x = fromX + (x0 - fromX) * k;
      middle.y = fromY + (toY - fromY) * k - Math.sin(Math.PI * k) * R1 * 1.1;
      middle.angle -= dt * 6 * (1 - k);
      if (pt >= 0.55) {
        middle.x = x0;
        middle.y = toY;
        head.y = -R3 * 2;
        headVy = 0;
        go("drop");
      }
    }

    if (phase === "drop") {
      // The head falls from the sky and lands with a soft squash.
      const rest = middle.y - middle.r - head.r + R2 * 0.2;
      headVy += 2200 * dt;
      head.y += headVy * dt;
      if (head.y >= rest) {
        head.y = rest;
        if (headBounced < 1 && headVy > 300) {
          headVy = -headVy * 0.28;
          head.squash = 0.18;
          headBounced++;
        } else {
          headVy = 0;
          go("dress");
        }
      }
    }
    head.squash *= 0.86;

    if (phase === "dress" && pt > 1.4) {
      go("wave");
      if (!greeted) {
        greeted = true;
        cb.onGreet({ x: head.x, y: head.y - head.r * 1.9 });
      }
    }
    if (phase === "wave" && pt > 6.5) go("melt");
    if (phase === "melt") {
      alpha = 1 - ease(pt / 1.4);
      bottom.y += dt * 30;
      middle.y += dt * 30;
      head.y += dt * 30;
      if (pt > 1.4) {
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
    const built =
      phase === "drop" ||
      phase === "dress" ||
      phase === "wave" ||
      phase === "melt";
    if (phase !== "fall" && phase !== "settle") {
      // A soft shadow under the snowman.
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(bottom.x, H - 1, bottom.r * 1.1, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      drawBall(bottom);
      drawBall(middle);
      if (built) drawBall(head);
    }
    if (phase === "dress" || phase === "wave" || phase === "melt") {
      const k = phase === "dress" ? pt : 2;
      drawDress(k, t);
    }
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
  };
}
