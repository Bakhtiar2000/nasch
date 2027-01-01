import { describe, expect, it } from "vitest";
import { REACH, durationOf, stepAt, trailOf, type Pt } from "./coco-moves";

const upright = (rot: number) => {
  const r = ((rot % 360) + 360) % 360;
  return r < 0.01 || r > 359.99;
};

const cases: [string, Pt, Pt][] = [
  ["along a row to the right", { x: 100, y: 400 }, { x: 420, y: 400 }],
  ["along a row to the left", { x: 420, y: 400 }, { x: 100, y: 400 }],
  ["to a row a little lower", { x: 100, y: 400 }, { x: 380, y: 410 }],
  ["a short hop", { x: 100, y: 400 }, { x: 150, y: 400 }],
  ["far down the page", { x: 300, y: 100 }, { x: 320, y: 1400 }],
];

describe.each(["side", "down", "up"] as const)("the %s move", (which) => {
  it.each(cases)("%s starts and ends on its spots, upright", (_, a, b) => {
    const s = stepAt(which, 0, a, b).frame;
    const e = stepAt(which, 1, a, b).frame;
    expect(s.x).toBeCloseTo(a.x, 1);
    expect(s.y).toBeCloseTo(a.y, 1);
    expect(e.x).toBeCloseTo(b.x, 1);
    expect(e.y).toBeCloseTo(b.y, 1);
    for (const f of [s, e]) {
      expect(upright(f.rot)).toBe(true);
      expect(f.sx).toBeCloseTo(1, 2);
      expect(f.sy).toBeCloseTo(1, 2);
    }
  });

  it("stays finite all the way", () => {
    for (const [, a, b] of cases)
      for (let i = 0; i <= 50; i++) {
        const f = stepAt(which, i / 50, a, b).frame;
        expect(Number.isFinite(f.x + f.y + f.rot)).toBe(true);
      }
  });
});

describe("the vine swing", () => {
  it("keeps his hand on the vine while he swings", () => {
    const a = { x: 100, y: 400 };
    const b = { x: 380, y: 410 };
    let held = 0;
    for (let i = 0; i <= 20; i++) {
      const { frame, fx } = stepAt("side", 0.2 + i * 0.033, a, b);
      if (!fx.vine || frame.pivot.py > 0.2) continue;
      held++;
      expect(fx.vine.to.x).toBeCloseTo(frame.x, 5);
      expect(fx.vine.to.y).toBeCloseTo(frame.y - REACH, 5);
    }
    expect(held).toBeGreaterThan(10);
  });

  it("hangs the vine above both hand holds", () => {
    const { fx } = stepAt("side", 0.5, { x: 100, y: 400 }, { x: 380, y: 410 });
    expect(fx.vine!.from.y).toBeLessThan(400 - REACH);
  });

  it("going left is the same swing mirrored, facing left", () => {
    const l = stepAt("side", 0.5, { x: 400, y: 300 }, { x: 100, y: 300 });
    const r = stepAt("side", 0.5, { x: -400, y: 300 }, { x: -100, y: 300 });
    expect(l.flip).toBe(true);
    expect(r.flip).toBe(false);
    expect(l.frame.x).toBeCloseTo(-r.frame.x, 5);
    expect(l.frame.rot).toBeCloseTo(-r.frame.rot, 5);
    expect(l.fx.vine!.from.x).toBeCloseTo(-r.fx.vine!.from.x, 5);
  });
});

describe("the drop", () => {
  it("arcs up before it falls", () => {
    const a = { x: 300, y: 400 };
    const b = { x: 300, y: 520 };
    expect(stepAt("down", 0.2, a, b).frame.y).toBeLessThan(a.y);
  });

  it("leaves a trail along its own path", () => {
    const a = { x: 100, y: 100 };
    const b = { x: 200, y: 400 };
    const pts = trailOf("down", a, b, 0, 1);
    expect(pts[0].x).toBeCloseTo(a.x, 1);
    expect(pts.at(-1)!.y).toBeCloseTo(b.y, 1);
  });
});

describe("the leap up", () => {
  it.each([
    ["a short way", { x: 300, y: 400 }, { x: 360, y: 250 }],
    ["from the foot of the screen", { x: 900, y: 900 }, { x: 1380, y: 170 }],
  ])("rises %s to what he grabs without going past it", (_, a, b) => {
    for (let i = 0; i <= 20; i++) {
      const { frame } = stepAt("up", i / 20, a, b);
      expect(frame.y).toBeGreaterThanOrEqual(b.y - 18);
      expect(frame.y).toBeLessThanOrEqual(a.y);
    }
    const e = stepAt("up", 1, a, b).frame;
    expect(e.x).toBeCloseTo(b.x, 1);
    expect(e.y).toBeCloseTo(b.y, 1);
  });
});

describe("durationOf", () => {
  it("takes longer over longer distances, within limits", () => {
    expect(durationOf("side", 200)).toBeCloseTo(1600, 5);
    expect(durationOf("side", 2000)).toBeCloseTo(1600 * 1.5, 5);
    expect(durationOf("down", 10)).toBeCloseTo(900 * 0.7, 5);
  });
});
