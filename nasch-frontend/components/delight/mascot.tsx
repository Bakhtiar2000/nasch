"use client";

import { useEffect, useId, useState } from "react";
import { siteConfig } from "@/site.config";
import { cn } from "@/lib/utils";

/** Make every mascot on the page happy for a while (a tap does this). */
export const MASCOT_EVENT = "nasch:mascot";

export function cheerMascot(ms = 3200) {
  window.dispatchEvent(new CustomEvent(MASCOT_EVENT, { detail: { ms } }));
}

/**
 * `sit` swings his feet and looks down, `point` points down-left at what he
 * stands on, `run` and `jump` are for travelling (D-107).
 */
export type MascotMood =
  "idle" | "wave" | "happy" | "curious" | "sit" | "point" | "run" | "jump";

const C = siteConfig.brand.colors;

/**
 * Chunk, the Nasch Chocolate mascot (D-82, replacing Nibs of D-79): a square
 * of dark chocolate bar with a bite gone, standing in his gold foil. He
 * blinks and bobs, waves when
 * `mood="wave"`, and jumps for joy when the chocolate rain starts (or when
 * tickled, if `interactive`). Pure SVG and CSS (globals.css, `.mascot`): all
 * movement stops for visitors who ask for reduced motion.
 */
export function Mascot({
  mood = "idle",
  size = 120,
  className,
  say,
  sayAt = "left",
  interactive,
  label,
}: {
  mood?: MascotMood;
  /** Width in CSS pixels. */
  size?: number;
  className?: string;
  /** A speech bubble. */
  say?: string;
  sayAt?: "left" | "right" | "top";
  /** A button: a tap makes him laugh. */
  interactive?: boolean;
  /** Accessible name when he is not decoration. */
  label?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [cheer, setCheer] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ ms?: number }>).detail;
      setCheer(true);
      clearTimeout(timer);
      timer = setTimeout(() => setCheer(false), d?.ms ?? 3200);
    };
    window.addEventListener(MASCOT_EVENT, on);
    return () => {
      window.removeEventListener(MASCOT_EVENT, on);
      clearTimeout(timer);
    };
  }, []);

  if (!siteConfig.delight.mascot) return null;
  const shown: MascotMood = cheer ? "happy" : mood;
  const happy = shown === "happy";
  const sit = shown === "sit";
  const point = shown === "point";
  const bar = `chunk-bar-${uid}`;
  const foil = `chunk-foil-${uid}`;
  const bite = `chunk-bite-${uid}`;
  const ink = C.ivory;
  const arm = (x: number, turn: number) => (
    <ellipse
      cx={x}
      cy="72"
      rx="7"
      ry="12"
      transform={`rotate(${turn} ${x} 72)`}
      fill="#2a1a15"
      stroke={C.caramel}
      strokeOpacity="0.55"
      strokeWidth="1.4"
    />
  );

  const art = (
    <svg
      viewBox="0 0 120 132"
      width={size}
      height={(size * 132) / 120}
      className="mascot-art overflow-visible"
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={bar} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={C.cocoa} />
          <stop offset="1" stopColor="#1f130f" />
        </linearGradient>
        <linearGradient id={foil} x1="0" x2="1">
          <stop offset="0" stopColor={C.gold} />
          <stop offset="0.5" stopColor="#e6c98c" />
          <stop offset="1" stopColor={C.gold} />
        </linearGradient>
        {/* The bite out of the top corner. */}
        <mask id={bite}>
          <rect width="120" height="132" fill="#fff" />
          <circle cx="96" cy="20" r="11" fill="#000" />
          <circle cx="101" cy="33" r="7" fill="#000" />
          <circle cx="85" cy="15" r="6" fill="#000" />
        </mask>
      </defs>

      <ellipse
        className="mascot-shadow"
        cx="60"
        cy="127"
        rx="34"
        ry="4.5"
        fill={C.cocoa}
        opacity="0.18"
      />

      <g className="mascot-body">
        {point ? (
          // One arm out, down and to the left, at what he stands on.
          <g className="mascot-point">
            <ellipse
              cx="15"
              cy="84"
              rx="6.5"
              ry="13"
              transform="rotate(38 15 84)"
              fill="#2a1a15"
              stroke={C.caramel}
              strokeOpacity="0.55"
              strokeWidth="1.4"
            />
            <path
              d="M6.5 95l-3.8 4.8"
              stroke="#2a1a15"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            {/* A ripple at the fingertip, so the point is seen (globals.css). */}
            <circle
              className="mascot-tap"
              cx="1.5"
              cy="101.5"
              r="4"
              fill="none"
              stroke={C.gold}
              strokeWidth="2.2"
            />
          </g>
        ) : (
          <g className="mascot-arm-left">{arm(19, 28)}</g>
        )}
        <g className="mascot-arm-right">{arm(101, -28)}</g>
        {sit ? (
          // Sitting on an edge: legs hang over it and swing.
          [46, 74].map((x, k) => (
            <g key={x} className={k ? "mascot-leg-right" : "mascot-leg-left"}>
              <rect
                x={x - 3.5}
                y="106"
                width="7"
                height="20"
                rx="3.5"
                fill="#2a1a15"
              />
              <ellipse cx={x} cy="127" rx="6.5" ry="4" fill="#2a1a15" />
            </g>
          ))
        ) : (
          <>
            <g className="mascot-foot-left">
              <ellipse cx="46" cy="120" rx="9" ry="5" fill="#2a1a15" />
            </g>
            <g className="mascot-foot-right">
              <ellipse cx="74" cy="120" rx="9" ry="5" fill="#2a1a15" />
            </g>
          </>
        )}

        {/* The square of chocolate: six segments, one bite gone. A thin
            caramel edge keeps him visible on cocoa. */}
        <g mask={`url(#${bite})`}>
          <rect
            x="24"
            y="16"
            width="72"
            height="100"
            rx="8"
            fill={`url(#${bar})`}
            stroke={C.caramel}
            strokeOpacity="0.55"
            strokeWidth="1.6"
          />
          {[16, 49, 82].map((y) =>
            [24, 60].map((x) => (
              <rect
                key={`${x}-${y}`}
                x={x + 4}
                y={y + 4}
                width="28"
                height="25"
                rx="4"
                fill="none"
                stroke={C.caramel}
                strokeOpacity="0.35"
                strokeWidth="1.6"
              />
            )),
          )}
        </g>

        {/* Face */}
        <g transform="translate(60 60) scale(0.95) translate(-60 -60)">
          <g className={cn("mascot-eyes", happy && "hidden")}>
            {[46, 74].map((x) => (
              <ellipse
                key={x}
                cx={x}
                cy="58"
                rx="8.5"
                ry="10.5"
                fill={C.ivory}
              />
            ))}
            <g
              className={shown === "curious" ? "mascot-look" : undefined}
              transform={sit ? "translate(-1 3.6)" : undefined}
            >
              <circle cx="47.5" cy="60" r="5.2" fill="#1a0f0c" />
              <circle cx="75.5" cy="60" r="5.2" fill="#1a0f0c" />
              <circle cx="49.5" cy="57.5" r="1.8" fill="#fff" />
              <circle cx="77.5" cy="57.5" r="1.8" fill="#fff" />
            </g>
          </g>
          {happy ? (
            <g stroke={ink} strokeWidth="3.6" strokeLinecap="round" fill="none">
              <path d="M38 60q8-10 16 0" />
              <path d="M66 60q8-10 16 0" />
            </g>
          ) : null}
          {shown === "curious" ? (
            <g stroke={C.caramel} strokeWidth="2.6" strokeLinecap="round">
              <path d="M38 44l13 3" />
              <path d="M70 46l12-4" />
            </g>
          ) : null}
          <ellipse
            cx="35"
            cy="73"
            rx="6"
            ry="3.6"
            fill={C.burgundy}
            opacity="0.75"
          />
          <ellipse
            cx="85"
            cy="73"
            rx="6"
            ry="3.6"
            fill={C.burgundy}
            opacity="0.75"
          />
          {happy ? (
            <path
              d="M50 73q10 16 20 0Z"
              fill={C.burgundy}
              stroke={ink}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          ) : shown === "curious" ? (
            <ellipse
              cx="60"
              cy="78"
              rx="4"
              ry="3.2"
              fill="none"
              stroke={ink}
              strokeWidth="2.6"
            />
          ) : (
            <path
              d="M52 75q8 7 16 0"
              fill="none"
              stroke={ink}
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
        </g>

        {/* He stands in his gold foil, a burgundy band round it. */}
        <path
          d="M22 94l6-5 6 5 6-5 6 5 6-5 6 5 6-5 6 5 6-5 6 5 6-5 6 5v20a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4Z"
          fill={`url(#${foil})`}
        />
        <rect
          x="22"
          y="103"
          width="76"
          height="5"
          fill={C.burgundy}
          opacity="0.85"
        />
        <path
          d="M85 9l2.5 5 5.5 1-4 3.5 1 5.5-5-3-5 3 1-5.5-4-3.5 5.5-1Z"
          fill={C.gold}
          className="mascot-flake"
        />
      </g>

      {/* Joy */}
      {happy ? (
        <g fill={C.gold}>
          {[
            [10, 30, 0],
            [108, 22, 1],
            [104, 100, 2],
            [12, 104, 3],
          ].map(([x, y, i]) => (
            <path
              key={i}
              className="mascot-sparkle"
              style={{ animationDelay: `${i * 120}ms` }}
              d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z`}
            />
          ))}
        </g>
      ) : null}
    </svg>
  );

  const bubble = say ? (
    <span
      className={cn(
        "mascot-bubble pointer-events-none absolute z-10 w-max max-w-[13rem] rounded-2xl border border-biscuit/70 bg-ivory px-3.5 py-2 text-left font-display text-base italic leading-snug text-cocoa shadow-lift",
        sayAt === "left" && "right-[85%] top-[8%]",
        sayAt === "right" && "left-[85%] top-[8%]",
        sayAt === "top" && "bottom-[95%] left-1/2 -translate-x-1/2",
      )}
    >
      {say}
    </span>
  ) : null;

  const cls = cn("mascot relative inline-block select-none", className);
  if (interactive)
    return (
      <button
        type="button"
        data-mood={shown}
        className={cn(
          cls,
          "cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold",
        )}
        aria-label={label ?? `Say hello to ${siteConfig.delight.mascotName}`}
        onClick={() => cheerMascot(2200)}
      >
        {bubble}
        {art}
      </button>
    );
  return (
    <span
      data-mood={shown}
      className={cls}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {bubble}
      {art}
    </span>
  );
}
