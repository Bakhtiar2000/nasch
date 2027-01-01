/**
 * Where Coco goes next on the home page (D-107, D-112): the rules only, no DOM, so
 * they can be tested. `mascot-guide.tsx` measures the page and moves him.
 *
 * Everything is in viewport pixels. Boxes are the home page's cards in
 * document order; `group` tells cards of one list (one section) apart.
 *
 * He only ever moves on down the page. When the visitor scrolls back up he
 * stays where he is, out of sight below, until they come back to him.
 */

export type Box = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  group: number;
};

export type View = {
  /** The sticky header's lower edge: he never stands under it. */
  navBottom: number;
  height: number;
  width: number;
  /** How tall he stands, so his head clears the header. */
  reach: number;
};

export type At =
  { kind: "seat" } | { kind: "card"; index: number } | { kind: "footer" };

export type Signals = {
  /** The page scrolled down since the last look. */
  down: boolean;
  /** He has stood still, and so has the page, for five seconds. */
  idle: boolean;
  /** His spot in the footer is on screen. */
  footerShowing: boolean;
};

export type Next =
  | { kind: "seat" }
  | { kind: "card"; index: number; run?: boolean }
  | { kind: "footer" }
  | null;

/** Cards of one row: one list, tops within a few pixels (staggered reveals). */
const ROW = 12;

const centre = (b: Box) => (b.left + b.right) / 2;

/** Wholly across the screen sideways (a carousel can hide part of a card). */
function across(b: Box, v: View) {
  return b.left >= -1 && b.right <= v.width + 1;
}

/**
 * A card he may land on: its top edge sits below the header with room for him,
 * and enough of it shows that the visitor is looking at it.
 */
export function inView(b: Box, v: View) {
  const showing = Math.min(140, (b.bottom - b.top) * 0.4);
  return (
    across(b, v) &&
    b.top >= v.navBottom + v.reach &&
    b.top <= v.height - showing
  );
}

/** Of `candidates`, the highest row, then the closest column. */
function nearest(boxes: Box[], from: Box, candidates: number[]): number {
  if (!candidates.length) return -1;
  const rowTop = Math.min(...candidates.map((i) => boxes[i].top));
  let best = -1;
  let gap = Infinity;
  for (const i of candidates) {
    if (Math.abs(boxes[i].top - rowTop) > ROW) continue;
    const d = Math.abs(centre(boxes[i]) - centre(from));
    if (d < gap) [best, gap] = [i, d];
  }
  return best;
}

/** The card straight below: the next row down (any section), closest column. */
export function below(boxes: Box[], i: number, v?: View): number {
  const from = boxes[i];
  const lower = boxes
    .map((_, j) => j)
    .filter(
      (j) =>
        boxes[j].top > from.top + ROW &&
        // Passing the header: only cards still ahead of the visitor.
        (!v || boxes[j].top >= v.navBottom + v.reach),
    );
  return nearest(boxes, from, lower);
}

/** The next card to the right in the same row, if the visitor can see it. */
export function nextInRow(boxes: Box[], i: number, v: View): number {
  const from = boxes[i];
  let best = -1;
  for (let j = 0; j < boxes.length; j++) {
    const b = boxes[j];
    if (b.group !== from.group || Math.abs(b.top - from.top) > ROW) continue;
    if (b.left <= from.left + 1) continue;
    if (best === -1 || b.left < boxes[best].left) best = j;
  }
  return best !== -1 && inView(boxes[best], v) ? best : -1;
}

const firstInView = (boxes: Box[], v: View) =>
  boxes.findIndex((b) => inView(b, v));

/** One look around: where he goes now, or null to stay. */
export function decide(
  at: At,
  boxes: Box[],
  v: View,
  { down, idle, footerShowing }: Signals,
): Next {
  const card = (index: number, run?: boolean): Next =>
    index === -1 ? null : { kind: "card", index, run };

  if (at.kind === "seat") {
    const j = firstInView(boxes, v);
    // Scrolled all the way down past the last card: straight to the footer.
    return j === -1 && footerShowing ? { kind: "footer" } : card(j);
  }

  // The end of the page: he stays there, however far back up the visitor goes.
  if (at.kind === "footer") return null;

  const b = boxes[at.index];
  if (!b) {
    // His card went away (a section re-rendered): the next one showing.
    const j = firstInView(boxes, v);
    if (j !== -1) return card(j);
    return footerShowing ? { kind: "footer" } : null;
  }

  // About to slip under the header: on to the next card ahead, however far.
  if (b.top < v.navBottom + v.reach) {
    const j = below(boxes, at.index, v);
    return j === -1 ? { kind: "footer" } : card(j);
  }

  // His card is below the screen: the visitor went back up. He waits there.
  if (b.top > v.height - 24) return null;

  // A carousel slid his card out of sight: the nearest one showing in its row
  // (none showing: he waits with his card).
  if (!across(b, v)) {
    let best = -1;
    boxes.forEach((o, j) => {
      if (o.group !== b.group || Math.abs(o.top - b.top) > ROW) return;
      if (!inView(o, v)) return;
      const d = Math.abs(centre(o) - centre(b));
      if (best === -1 || d < Math.abs(centre(boxes[best]) - centre(b)))
        best = j;
    });
    return card(best);
  }

  if (down) {
    const j = below(boxes, at.index);
    if (j !== -1 && inView(boxes[j], v)) return card(j);
  }

  if (idle) return card(nextInRow(boxes, at.index, v), true);

  return null;
}
