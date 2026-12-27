import { cn } from "@/lib/utils";

/*
 * Decorative brand drawings. Every colour is a brand variable (site.config.ts),
 * so they follow a palette change. All are aria-hidden: they carry no content.
 */

/** Chocolate tones derived from the brand palette. */
const TONE = {
  dark: "color-mix(in oklab, var(--brand-cocoa) 82%, black)",
  milk: "color-mix(in oklab, var(--brand-cocoa) 55%, var(--brand-caramel))",
  white: "color-mix(in oklab, var(--brand-ivory) 80%, var(--brand-biscuit))",
  gold: "var(--brand-gold)",
} as const;

// [centre x, neck half-width, length, bulb radius] on a 1440-wide band.
const DRIPS: [number, number, number, number][] = [
  [70, 22, 22, 7],
  [205, 30, 46, 10],
  [330, 18, 16, 6],
  [470, 34, 58, 11],
  [610, 20, 26, 7],
  [760, 26, 40, 9],
  [905, 16, 14, 5],
  [1030, 32, 52, 10],
  [1170, 20, 22, 7],
  [1300, 28, 36, 9],
  [1405, 16, 18, 6],
];
const BAND = 10;

/** One drip as a closed path hanging from the band's lower edge. */
function dripPath([x, w, len, r]: (typeof DRIPS)[number]) {
  const y = BAND + len - r;
  return [
    `M${x + w},${BAND - 1}`,
    `Q${x + w * 0.2},${BAND + 1} ${x + r},${y}`,
    `A${r},${r} 0 1 1 ${x - r},${y}`,
    `Q${x - w * 0.2},${BAND + 1} ${x - w},${BAND - 1}`,
    "Z",
  ].join(" ");
}

/**
 * Melted chocolate hanging from the edge above it. Each drip sways on its
 * own beat and the longest let a drop fall now and then.
 */
export function ChocolateDrip({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 80"
      preserveAspectRatio="xMidYMin slice"
      className={cn("block h-12 w-full sm:h-16", className)}
      fill="currentColor"
    >
      <rect x="0" y="0" width="1440" height={BAND} />
      {DRIPS.map((d, i) => (
        <path
          key={d[0]}
          d={dripPath(d)}
          className="drip-wave"
          style={{
            animationDelay: `${(i * 0.73) % 4}s`,
            transformBox: "fill-box",
          }}
        />
      ))}
      {DRIPS.filter((d) => d[2] >= 40).map((d, i) => (
        <circle
          key={`drop-${d[0]}`}
          cx={d[0]}
          cy={BAND + d[2] + d[3] * 0.6}
          r={d[3] * 0.45}
          className="drip-drop"
          style={{ animationDelay: `${i * 1.4}s`, transformBox: "fill-box" }}
        />
      ))}
    </svg>
  );
}

/** A soft, melted surface: the top edge of a chocolate section. */
export function MeltedEdge({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 40"
      preserveAspectRatio="none"
      className={cn("block h-6 w-full sm:h-10", className)}
      fill="currentColor"
    >
      <path d="M0,40 L0,22 C120,6 240,30 360,20 C480,10 560,0 720,14 C860,26 980,34 1100,18 C1220,4 1330,12 1440,24 L1440,40 Z" />
    </svg>
  );
}

function Truffle({ dusted }: { dusted: string }) {
  return (
    <svg viewBox="0 0 64 64" className="size-full">
      <circle cx="32" cy="32" r="28" fill={TONE.dark} />
      <circle cx="24" cy="22" r="12" fill="white" opacity="0.08" />
      {[
        [20, 30],
        [34, 18],
        [42, 34],
        [28, 44],
        [44, 46],
        [16, 40],
        [38, 26],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill={dusted} />
      ))}
    </svg>
  );
}

function Square() {
  return (
    <svg viewBox="0 0 64 64" className="size-full">
      <rect x="6" y="6" width="52" height="52" rx="6" fill={TONE.milk} />
      <rect
        x="12"
        y="12"
        width="40"
        height="40"
        rx="3"
        fill="none"
        stroke="white"
        strokeOpacity="0.18"
        strokeWidth="2"
      />
      <path
        d="M32 12 V52 M12 32 H52"
        stroke="black"
        strokeOpacity="0.18"
        strokeWidth="2"
      />
    </svg>
  );
}

function Bean() {
  return (
    <svg viewBox="0 0 64 64" className="size-full">
      <ellipse cx="32" cy="32" rx="16" ry="26" fill={TONE.milk} />
      <path
        d="M32 8 C26 22 38 42 32 56"
        stroke="black"
        strokeOpacity="0.3"
        strokeWidth="2.5"
        fill="none"
      />
    </svg>
  );
}

function Bonbon() {
  return (
    <svg viewBox="0 0 64 64" className="size-full">
      <path d="M8 40 L32 8 L56 40 Z" fill={TONE.white} />
      <path
        d="M8 40 L32 8 L56 40"
        fill="none"
        stroke={TONE.gold}
        strokeWidth="2"
      />
      <path d="M14 46 H50 L44 58 H20 Z" fill={TONE.gold} />
      <path
        d="M22 46 L24 58 M32 46 V58 M42 46 L40 58"
        stroke="black"
        strokeOpacity="0.2"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Chocolates drifting slowly in the hero's free corner. `--r` is each piece's
 * resting tilt; the float animation rocks it gently around that.
 */
export function FloatingChocolates({ className }: { className?: string }) {
  const pieces = [
    {
      el: <Truffle dusted={TONE.gold} />,
      cls: "right-[8%] top-[14%] size-20",
      r: "-8deg",
      d: "0s",
    },
    {
      el: <Square />,
      cls: "right-[30%] top-[22%] size-14",
      r: "14deg",
      d: "-2.4s",
    },
    {
      el: <Bean />,
      cls: "right-[18%] top-[56%] size-16",
      r: "-24deg",
      d: "-1.2s",
    },
    {
      el: <Bonbon />,
      cls: "right-[4%] bottom-[16%] size-14",
      r: "8deg",
      d: "-3.6s",
    },
    {
      el: <Truffle dusted={TONE.white} />,
      cls: "right-[38%] bottom-[18%] size-10",
      r: "0deg",
      d: "-5s",
    },
  ];
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0", className)}
    >
      {pieces.map((p) => (
        <div
          key={p.cls}
          className={cn(
            "absolute drop-shadow-xl motion-safe:animate-float",
            p.cls,
          )}
          style={{ "--r": p.r, animationDelay: p.d } as React.CSSProperties}
        >
          {p.el}
        </div>
      ))}
    </div>
  );
}

/** Eyebrow, display heading and an optional link on the right. */
export function SectionHeading({
  id,
  eyebrow,
  title,
  action,
  className,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-8 flex flex-wrap items-end justify-between gap-4",
        className,
      )}
    >
      <div>
        {eyebrow ? (
          <p className="eyebrow mb-2 flex items-center gap-3 text-burgundy">
            <span aria-hidden className="h-px w-8 bg-caramel" />
            {eyebrow}
          </p>
        ) : null}
        <h2
          id={id}
          className="font-display text-4xl font-semibold tracking-tight sm:text-5xl"
        >
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}
