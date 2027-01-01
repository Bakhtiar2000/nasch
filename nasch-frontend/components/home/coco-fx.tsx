import { siteConfig } from "@/site.config";
import type { Burst, Fx, Pt } from "./coco-moves";

/**
 * What Coco leaves about as he moves (D-112): his vine, the dashed line
 * behind a drop, and leaves when he lands. SVG in mascot units; the guide
 * scales it to his size. `Behind` goes under him, `InFront` over him.
 */

const C = siteConfig.brand.colors;
const VINE = "#6f7a5c";

function Vine({ from, to }: { from: Pt; to: Pt }) {
  const turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  const leaf = (k: number, side: number) => {
    const x = from.x + (to.x - from.x) * k + side * 4;
    const y = from.y + (to.y - from.y) * k;
    return (
      <ellipse
        key={k}
        cx={x}
        cy={y}
        rx="5"
        ry="2.4"
        transform={`rotate(${turn + side * 40} ${x} ${y})`}
        fill={C.sage}
      />
    );
  };
  return (
    <g>
      <line
        x1={from.x}
        y1={from.y}
        x2={to.x}
        y2={to.y}
        stroke={VINE}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {leaf(0.3, 1)}
      {leaf(0.55, -1)}
      {leaf(0.8, 1)}
    </g>
  );
}

export function Behind({
  fx,
  trail,
}: {
  fx: Fx;
  trail?: { points: Pt[]; opacity: number };
}) {
  return (
    <g>
      {trail ? (
        <polyline
          points={trail.points.map((p) => `${p.x},${p.y}`).join(" ")}
          opacity={trail.opacity}
          fill="none"
          stroke={C.caramel}
          strokeWidth="3"
          strokeDasharray="9 7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {fx.vine ? <Vine {...fx.vine} /> : null}
    </g>
  );
}

/** Leaves fluttering out and down where he landed. */
export function InFront({ leaves }: { leaves?: Burst }) {
  if (!leaves) return null;
  const { x: bx, y: by, p } = leaves;
  const e = 1 - (1 - p) * (1 - p);
  return (
    <g fill={C.sage} opacity={1 - p}>
      {[0, 1, 2, 3, 4].map((i) => {
        const x = bx + (i - 2) * 14 * e;
        const y = by - 22 * e + 26 * p * p - (i % 2) * 6;
        return (
          <ellipse
            key={i}
            cx={x}
            cy={y}
            rx="5"
            ry="2.4"
            transform={`rotate(${i * 70 + p * 260} ${x} ${y})`}
          />
        );
      })}
    </g>
  );
}
