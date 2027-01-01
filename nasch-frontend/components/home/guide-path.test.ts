import { describe, expect, it } from "vitest";
import {
  below,
  decide,
  inView,
  nextInRow,
  type Box,
  type Signals,
  type View,
} from "./guide-path";

const view: View = { navBottom: 72, height: 900, width: 1280, reach: 60 };

/** A grid of cards: `cols` across, rows of 300 px tall cards 40 px apart. */
function grid(rows: number, cols: number, top: number, group = 0): Box[] {
  const out: Box[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const t = top + r * 340;
      out.push({
        top: t,
        bottom: t + 300,
        left: 100 + c * 360,
        right: 420 + c * 360,
        group,
      });
    }
  return out;
}

const still: Signals = { down: false, idle: false, footerShowing: false };
const idle = { ...still, idle: true };
const down = { ...still, down: true };

describe("inView", () => {
  it("needs room under the header and enough of the card showing", () => {
    expect(
      inView({ top: 200, bottom: 500, left: 0, right: 300, group: 0 }, view),
    ).toBe(true);
    // Head would be under the header.
    expect(
      inView({ top: 100, bottom: 400, left: 0, right: 300, group: 0 }, view),
    ).toBe(false);
    // Only a sliver showing at the bottom.
    expect(
      inView({ top: 850, bottom: 1150, left: 0, right: 300, group: 0 }, view),
    ).toBe(false);
    // Half off the side (a carousel).
    expect(
      inView(
        { top: 200, bottom: 500, left: 1100, right: 1400, group: 0 },
        view,
      ),
    ).toBe(false);
  });
});

describe("decide", () => {
  it("stays on the logo until a card shows, then jumps to the first one", () => {
    expect(decide({ kind: "seat" }, grid(2, 3, 1200), view, still)).toBeNull();
    expect(decide({ kind: "seat" }, grid(2, 3, 400), view, still)).toEqual({
      kind: "card",
      index: 0,
      run: undefined,
    });
  });

  it("after five idle seconds runs to the next card in the row, and stops at the last", () => {
    const boxes = grid(2, 3, 200);
    expect(decide({ kind: "card", index: 0 }, boxes, view, idle)).toEqual({
      kind: "card",
      index: 1,
      run: true,
    });
    expect(decide({ kind: "card", index: 2 }, boxes, view, idle)).toBeNull();
  });

  it("does not run to a card the visitor cannot see", () => {
    // Third card hangs off the right edge.
    const boxes = grid(1, 4, 200);
    expect(nextInRow(boxes, 2, view)).toBe(-1);
  });

  it("on scrolling down jumps to the card straight below (2nd → 5th)", () => {
    const boxes = grid(2, 3, 150); // second row at 490: in view
    expect(decide({ kind: "card", index: 1 }, boxes, view, down)).toEqual({
      kind: "card",
      index: 4,
      run: undefined,
    });
  });

  it("does not jump down while the card below is still out of view", () => {
    const boxes = grid(2, 3, 450); // second row at 790: too little showing
    expect(decide({ kind: "card", index: 1 }, boxes, view, down)).toBeNull();
  });

  it("slipping under the header, goes to the next card ahead even far below", () => {
    const boxes = [...grid(1, 3, 100), ...grid(1, 3, 2400, 1)];
    expect(decide({ kind: "card", index: 1 }, boxes, view, still)).toEqual({
      kind: "card",
      index: 4,
      run: undefined,
    });
  });

  it("skips rows the visitor has already scrolled past", () => {
    const boxes = [
      ...grid(1, 2, 90),
      ...grid(1, 2, 100, 1),
      ...grid(1, 2, 700, 2),
    ];
    expect(below(boxes, 0, view)).toBe(4);
  });

  it("with no card left ahead, goes to the footer", () => {
    expect(
      decide({ kind: "card", index: 0 }, grid(1, 3, 100), view, still),
    ).toEqual({
      kind: "footer",
    });
  });

  it("when the visitor scrolls back up, stays on his card below the screen", () => {
    // Cards above are in view again; his own (index 4) is below the screen.
    const boxes = [...grid(1, 3, 200), ...grid(1, 3, 950, 1)];
    expect(decide({ kind: "card", index: 4 }, boxes, view, still)).toBeNull();
    expect(decide({ kind: "card", index: 4 }, boxes, view, idle)).toBeNull();
    // Nothing in view at all: still no trip back up to the logo.
    expect(
      decide({ kind: "card", index: 0 }, grid(1, 3, 950), view, idle),
    ).toBeNull();
  });

  it("carries on from his card when the visitor comes back to it", () => {
    const boxes = grid(2, 3, 150);
    expect(decide({ kind: "card", index: 1 }, boxes, view, down)).toEqual({
      kind: "card",
      index: 4,
      run: undefined,
    });
  });

  it("stays in the footer, however far back up the visitor goes", () => {
    const boxes = grid(2, 3, 150);
    expect(decide({ kind: "footer" }, boxes, view, still)).toBeNull();
    expect(decide({ kind: "footer" }, boxes, view, down)).toBeNull();
    expect(decide({ kind: "footer" }, [], view, idle)).toBeNull();
  });

  it("when his card goes away, takes the next one showing and never the logo", () => {
    const boxes = grid(1, 3, 200);
    expect(decide({ kind: "card", index: 9 }, boxes, view, still)).toEqual({
      kind: "card",
      index: 0,
      run: undefined,
    });
    expect(decide({ kind: "card", index: 9 }, [], view, still)).toBeNull();
  });

  it("from the logo, goes to the footer once it shows and no card does", () => {
    const shown = { ...still, footerShowing: true };
    expect(decide({ kind: "seat" }, grid(1, 3, -900), view, shown)).toEqual({
      kind: "footer",
    });
  });

  it("follows a carousel that slid his card away", () => {
    const boxes = grid(1, 3, 200).map((b) => ({
      ...b,
      left: b.left - 400,
      right: b.right - 400,
    }));
    // Card 0 is now off the left edge; card 1 (60..380) is the nearest showing.
    expect(decide({ kind: "card", index: 0 }, boxes, view, still)).toEqual({
      kind: "card",
      index: 1,
      run: undefined,
    });
  });

  it("waits with a carousel card whose row is off screen", () => {
    const boxes = grid(1, 3, 1200).map((b) => ({
      ...b,
      left: b.left - 400,
      right: b.right - 400,
    }));
    expect(decide({ kind: "card", index: 0 }, boxes, view, still)).toBeNull();
  });
});
