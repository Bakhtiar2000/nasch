"use client";

import { useEffect, useState } from "react";
import { siteConfig } from "@/site.config";
import { cn } from "@/lib/utils";

/** Make every mascot on the page happy for a while (a tap does this). */
export const MASCOT_EVENT = "nasch:mascot";

export function cheerMascot(ms = 3200) {
  window.dispatchEvent(new CustomEvent(MASCOT_EVENT, { detail: { ms } }));
}

/**
 * `sit` dangles his legs off an edge and looks down, `point` points down-left
 * at what he stands on, `run` is his vine swing and `jump` his drop (D-107).
 */
export type MascotMood =
  | "idle"
  | "wave"
  | "happy"
  | "curious"
  | "sit"
  | "point"
  | "run"
  | "jump";

const C = siteConfig.brand.colors;
const INK = "#1a0f0c";
const FUR = "#5b3a29";
const FACE = "#e2bf96";

function Eyes({ mood }: { mood: MascotMood }) {
  if (mood === "happy")
    return (
      <g fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round">
        <path d="M44.5 53q5.5-7 11 0M64.5 53q5.5-7 11 0" />
      </g>
    );
  // Looking down at what he points at, or off his seat.
  const down = mood === "point" || mood === "sit";
  const dx = mood === "point" ? -1.1 : mood === "curious" ? 1.4 : 0;
  const dy = down ? 2.2 : 0;
  return (
    <g className="coco-eyes">
      {[50, 70].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="52" rx="5.5" ry="6.3" fill={C.ivory} />
          <circle cx={x + 1 + dx} cy={53 + dy} r="3" fill={INK} />
          <circle cx={x + 2 + dx} cy={51 + dy} r="1.1" fill="#fff" />
        </g>
      ))}
    </g>
  );
}

function Mouth({ mood }: { mood: MascotMood }) {
  if (mood === "happy")
    return (
      <path
        d="M54 68q6 12 12 0Z"
        fill={C.burgundy}
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    );
  if (mood === "curious")
    return (
      <ellipse
        cx="60"
        cy="70"
        rx="3"
        ry="2.6"
        fill="none"
        stroke={INK}
        strokeWidth="2.2"
      />
    );
  return (
    <path
      d="M54 69q6 7.2 12 0"
      fill="none"
      stroke={INK}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  );
}

/** His arms, by mood. */
function Arms({ mood }: { mood: MascotMood }) {
  const limb = {
    fill: "none",
    stroke: FUR,
    strokeWidth: 8,
    strokeLinecap: "round" as const,
  };
  switch (mood) {
    case "run":
      // One long arm up to the vine.
      return (
        <>
          <path d="M73 90Q82 50 60 16" {...limb} />
          <circle cx="60" cy="14" r="6" fill={FACE} />
          <path d="M45 92Q34 100 32 112" {...limb} />
        </>
      );
    case "jump":
      return (
        <>
          <path d="M45 90Q30 62 36 36" {...limb} />
          <path d="M75 90Q90 62 84 36" {...limb} />
          <circle cx="36" cy="34" r="5.5" fill={FACE} />
          <circle cx="84" cy="34" r="5.5" fill={FACE} />
        </>
      );
    case "happy":
      // Beating his chest.
      return (
        <>
          <g className="coco-beat-l">
            <path d="M44 92Q50 98 56 100" {...limb} />
            <circle cx="57" cy="100" r="5.5" fill={FACE} />
          </g>
          <g className="coco-beat-r">
            <path d="M76 92Q70 98 64 100" {...limb} />
            <circle cx="63" cy="100" r="5.5" fill={FACE} />
          </g>
        </>
      );
    case "wave":
      return (
        <>
          <path d="M44 94Q36 104 35 114" {...limb} />
          <circle cx="35" cy="116" r="5" fill={FACE} />
          <g className="coco-wave">
            <path d="M76 92Q92 76 90 56" {...limb} />
            <circle cx="90" cy="54" r="5.5" fill={FACE} />
          </g>
        </>
      );
    default: {
      const p = mood === "point";
      return (
        <>
          <path d={p ? "M45 94L20 110" : "M44 94Q36 104 35 114"} {...limb} />
          <path d="M76 94Q84 104 85 114" {...limb} />
          <circle cx={p ? 17 : 35} cy={p ? 112 : 116} r="5" fill={FACE} />
          <circle cx="85" cy="116" r="5" fill={FACE} />
        </>
      );
    }
  }
}

/**
 * Coco, the Nasch mascot (D-112, replacing Chunk of D-82): a cocoa-brown
 * monkey from the cacao trees. He swishes his curly tail, waves when
 * `mood="wave"`, and beats his chest for joy when tapped (if `interactive`)
 * or cheered. Pure SVG and CSS (globals.css, `.coco-*`): all movement stops
 * for visitors who ask for reduced motion.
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
  const sit = shown === "sit";
  const fur = { fill: "none", stroke: FUR, strokeLinecap: "round" as const };

  const art = (
    <svg
      viewBox="0 0 120 132"
      width={size}
      height={(size * 132) / 120}
      className={cn(
        "mascot-art overflow-visible",
        shown === "happy" && "coco-happy",
      )}
      aria-hidden
      focusable="false"
    >
      {sit || shown === "jump" ? null : (
        <ellipse
          cx="60"
          cy="127"
          rx="26"
          ry="3.6"
          fill={C.cocoa}
          opacity="0.16"
        />
      )}
      <path
        className="coco-tail"
        d={
          sit
            ? "M76 110C90 118 96 132 86 138"
            : "M78 110C104 112 112 86 98 78C88 73 84 88 94 89"
        }
        {...fur}
        strokeWidth="6"
      />
      {sit ? (
        // Sitting on an edge: his legs hang over it and swing.
        [50, 70].map((x, i) => (
          <g key={x} className={i ? "coco-swing-r" : "coco-swing-l"}>
            <rect
              x={x - 4.5}
              y="110"
              width="9"
              height="13"
              rx="4.5"
              fill={FUR}
            />
            <ellipse cx={x} cy="123" rx="6.8" ry="4" fill={FUR} />
          </g>
        ))
      ) : (
        <>
          <ellipse cx="49" cy="122" rx="9" ry="4.5" fill={FUR} />
          <ellipse cx="71" cy="122" rx="9" ry="4.5" fill={FUR} />
        </>
      )}
      <ellipse cx="60" cy="102" rx="21" ry="20" fill={FUR} />
      <ellipse cx="60" cy="106" rx="13" ry="13" fill={FACE} />
      <Arms mood={shown} />
      <g className={shown === "curious" ? "coco-tilt" : undefined}>
        <circle cx="31" cy="50" r="11" fill={FUR} />
        <circle cx="31" cy="50" r="6" fill={FACE} />
        <circle cx="89" cy="50" r="11" fill={FUR} />
        <circle cx="89" cy="50" r="6" fill={FACE} />
        <circle cx="60" cy="52" r="28" fill={FUR} />
        <circle cx="50" cy="52" r="11" fill={FACE} />
        <circle cx="70" cy="52" r="11" fill={FACE} />
        <ellipse cx="60" cy="66" rx="17" ry="13" fill={FACE} />
        <Eyes mood={shown} />
        <circle cx="57" cy="63" r="1.4" fill={INK} />
        <circle cx="63" cy="63" r="1.4" fill={INK} />
        <g fill={C.burgundy} opacity="0.45">
          <ellipse cx="42" cy="66" rx="4.5" ry="2.8" />
          <ellipse cx="78" cy="66" rx="4.5" ry="2.8" />
        </g>
        <Mouth mood={shown} />
      </g>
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
