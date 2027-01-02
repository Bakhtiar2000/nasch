"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { siteConfig } from "@/site.config";
import { cn } from "@/lib/utils";
import { isRaining, subscribeRain } from "./cocoa-flurry";

/** Make every mascot on the page happy for a while (a tap does this). */
export const MASCOT_EVENT = "nasch:mascot";

export function cheerMascot(ms = 3200) {
  window.dispatchEvent(new CustomEvent(MASCOT_EVENT, { detail: { ms } }));
}

/**
 * `sit` dangles his legs off an edge and looks down, `point` points down-left
 * at what he stands on, `run` is his vine swing and `jump` his drop (D-107).
 * `peek` is the page banner's: each time he comes up he waves once (D-114).
 */
export type MascotMood =
  | "idle"
  | "wave"
  | "happy"
  | "curious"
  | "sit"
  | "point"
  | "run"
  | "jump"
  | "peek";

const C = siteConfig.brand.colors;
const INK = "#1a0f0c";
const FUR = "#5b3a29";
const FACE = "#e2bf96";
const IRIS = "#7a4a26";
/** Where his eyes look with the pointer (D-115). */
const LOOKS: MascotMood[] = ["idle", "wave", "peek", "curious"];

/**
 * The wow face lasts WOW_MS from the moment the rain starts, not the whole
 * shower (D-116). One flag shared by every Coco on the page, so they agree.
 */
const WOW_MS = 2000;
let wowing = false;
let wasRaining = false;
let wowTimer: ReturnType<typeof setTimeout> | undefined;
let stopRain: (() => void) | undefined;
const wowFans = new Set<() => void>();
const isWowing = () => wowing;
function setWow(on: boolean) {
  if (wowing === on) return;
  wowing = on;
  wowFans.forEach((f) => f());
}
function onRain() {
  const now = isRaining();
  if (now && !wasRaining) {
    setWow(true);
    clearTimeout(wowTimer);
    wowTimer = setTimeout(() => setWow(false), WOW_MS);
  } else if (!now) {
    clearTimeout(wowTimer);
    setWow(false);
  }
  wasRaining = now;
}
function subscribeWow(f: () => void) {
  if (!wowFans.size) {
    // A Coco that mounts mid-rain missed the start: no wow for him.
    wasRaining = isRaining();
    stopRain = subscribeRain(onRain);
  }
  wowFans.add(f);
  return () => {
    wowFans.delete(f);
    if (wowFans.size) return;
    stopRain?.();
    clearTimeout(wowTimer);
    wowing = false;
  };
}

/** Per-instance ids for his shading (several Cocos can share a page). */
type Ids = Record<
  "fur" | "face" | "ear" | "eye" | "blush" | "shade" | "shine",
  string
>;

function Eyes({
  mood,
  wow,
  ids,
}: {
  mood: MascotMood;
  wow: boolean;
  ids: Ids;
}) {
  if (mood === "happy")
    return (
      <g fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round">
        <path d="M44.5 53q5.5-7 11 0M64.5 53q5.5-7 11 0" />
      </g>
    );
  // Looking down at what he points at, or off his seat.
  const down = mood === "point" || mood === "sit";
  const dx = wow
    ? -0.4
    : mood === "point"
      ? -1.1
      : mood === "curious"
        ? 1.4
        : 0;
  const dy = wow ? -1 : down ? 2.2 : 0;
  // Wow (it is raining chocolate): a little wider and rounder, looking up.
  return (
    <g className="coco-eyes">
      {[50, 70].map((x) => {
        const cx = x + 1 + dx;
        const cy = 52.5 + dy;
        return (
          <g key={x}>
            <ellipse
              cx={x}
              cy={wow ? 51.5 : 52}
              rx={wow ? 6.1 : 5.6}
              ry={wow ? 7.3 : 6.4}
              fill={`url(#${ids.eye})`}
            />
            {/* The iris, pupil and catchlights move together to look about. */}
            <g className="coco-look">
              <circle
                cx={cx}
                cy={cy}
                r={wow ? 3.1 : 3.5}
                fill={IRIS}
                stroke={INK}
                strokeOpacity="0.55"
                strokeWidth="0.6"
              />
              <circle cx={cx} cy={cy} r={wow ? 1.5 : 1.9} fill={INK} />
              <circle cx={cx + 1.2} cy={cy - 1.5} r="1.15" fill="#fff" />
              <circle
                cx={cx - 1}
                cy={cy + 1.2}
                r="0.5"
                fill="#fff"
                opacity="0.75"
              />
            </g>
          </g>
        );
      })}
    </g>
  );
}

function Mouth({ mood, wow }: { mood: MascotMood; wow: boolean }) {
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
  // A small round "oh", not a gasp.
  if (wow)
    return (
      <ellipse
        cx="60"
        cy="70.5"
        rx="2.9"
        ry="3.6"
        fill={C.burgundy}
        stroke={INK}
        strokeWidth="1.8"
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
    case "peek":
      // Coming up from below the banner: his right arm rises and waves once
      // each time (globals.css times it to the peek), then rests again.
      return (
        <>
          <path d="M44 94Q36 104 35 114" {...limb} />
          <circle cx="35" cy="116" r="5" fill={FACE} />
          <g className="coco-peek-rest">
            <path d="M76 94Q84 104 85 114" {...limb} />
            <circle cx="85" cy="116" r="5" fill={FACE} />
          </g>
          <g className="coco-peek-wave">
            <path d="M76 92Q100 84 104 62" {...limb} />
            <circle cx="104" cy="58" r="6" fill={FACE} />
          </g>
        </>
      );
    case "point":
      // A long arm reaching down past his feet to the card, a finger out,
      // jabbing at it with a gold tap at the tip.
      return (
        <>
          <path d="M76 94Q84 104 85 114" {...limb} />
          <circle cx="85" cy="116" r="5" fill={FACE} />
          <circle className="coco-tap" cx="3" cy="139" r="7" />
          <g className="coco-jab">
            <path d="M46 93Q26 100 12 126" {...limb} strokeWidth={9} />
            <circle cx="10" cy="129" r="6.5" fill={FACE} />
            <path
              d="M8 133L4 139"
              stroke={FACE}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </g>
        </>
      );
    case "wave":
      return (
        <>
          <path d="M44 94Q36 104 35 114" {...limb} />
          <circle cx="35" cy="116" r="5" fill={FACE} />
          <g className="coco-wave">
            <path d="M76 92Q100 84 104 62" {...limb} />
            <circle cx="104" cy="58" r="6" fill={FACE} />
          </g>
        </>
      );
    default:
      return (
        <>
          <path d="M44 94Q36 104 35 114" {...limb} />
          <path d="M76 94Q84 104 85 114" {...limb} />
          <circle cx="35" cy="116" r="5" fill={FACE} />
          <circle cx="85" cy="116" r="5" fill={FACE} />
        </>
      );
  }
}

/**
 * Coco, the Nasch mascot (D-112, replacing Chunk of D-82): a cocoa-brown
 * monkey from the cacao trees. He swishes his curly tail, waves when
 * `mood="wave"`, and beats his chest for joy when tapped (if `interactive`)
 * or cheered. When chocolate starts to rain he makes a small "wow" face for
 * two seconds (D-114, D-116).
 * To feel alive (D-115) he is shaded as if lit from the upper left, breathes,
 * blinks at no fixed beat, twitches an ear now and then, lets his head drift,
 * and, standing about, follows the pointer with his eyes.
 * Pure SVG and CSS (globals.css, `.coco-*`): all movement stops for visitors
 * who ask for reduced motion.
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
  const wowNow = useSyncExternalStore(subscribeWow, isWowing, () => false);
  const svg = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids: Ids = {
    fur: `${uid}f`,
    face: `${uid}c`,
    ear: `${uid}e`,
    eye: `${uid}y`,
    blush: `${uid}b`,
    shade: `${uid}s`,
    shine: `${uid}h`,
  };
  const shown: MascotMood = cheer ? "happy" : mood;
  const looks = LOOKS.includes(shown);

  // He blinks now and then, at no fixed beat, sometimes twice (D-115).
  useEffect(() => {
    const el = svg.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout>;
    const shut = (on: boolean) =>
      el
        .querySelectorAll(".coco-eyes")
        .forEach((e) => e.classList.toggle("is-shut", on));
    const blink = (then: () => void) => {
      shut(true);
      timer = setTimeout(() => {
        shut(false);
        then();
      }, 120);
    };
    const next = () => {
      timer = setTimeout(
        () =>
          blink(() =>
            Math.random() < 0.2
              ? (timer = setTimeout(() => blink(next), 170))
              : next(),
          ),
        2200 + Math.random() * 4300,
      );
    };
    next();
    return () => {
      clearTimeout(timer);
      shut(false);
    };
  }, []);

  // Standing about, his eyes follow the pointer (D-115).
  useEffect(() => {
    const el = svg.current;
    if (!el || !looks || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const apply = () =>
      el
        .querySelectorAll<SVGGElement>(".coco-look")
        .forEach((g) => (g.style.transform = `translate(${x}px, ${y}px)`));
    const step = () => {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      apply();
      raf =
        Math.abs(tx - x) + Math.abs(ty - y) > 0.02
          ? requestAnimationFrame(step)
          : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(step);
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const ddx = e.clientX - (r.left + r.width / 2);
      const ddy = e.clientY - (r.top + (r.height * 52) / 132);
      const d = Math.hypot(ddx, ddy) || 1;
      const k = Math.min(1, d / 160) * 1.7;
      tx = (ddx / d) * k;
      ty = (ddy / d) * k * 0.8;
      kick();
    };
    const away = () => {
      tx = 0;
      ty = 0;
      kick();
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", away);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", away);
      cancelAnimationFrame(raf);
      x = 0;
      y = 0;
      apply();
    };
  }, [looks]);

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
  const wow = wowNow && shown !== "happy";
  const sit = shown === "sit";
  const fur = { fill: "none", stroke: FUR, strokeLinecap: "round" as const };

  const art = (
    <svg
      ref={svg}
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
      <defs>
        {/* Light from the upper left: fur and skin shade into the far side. */}
        <radialGradient id={ids.fur} cx="0.38" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#85593d" />
          <stop offset="0.55" stopColor={FUR} />
          <stop offset="1" stopColor="#3b2418" />
        </radialGradient>
        <radialGradient id={ids.face} cx="0.42" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#f4dcbb" />
          <stop offset="0.6" stopColor={FACE} />
          <stop offset="1" stopColor="#c6976b" />
        </radialGradient>
        <radialGradient id={ids.ear} cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#c48c70" />
          <stop offset="1" stopColor="#ebc69c" />
        </radialGradient>
        <radialGradient id={ids.eye} cx="0.45" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.7" stopColor="#fbf3e8" />
          <stop offset="1" stopColor="#e3d1bb" />
        </radialGradient>
        <radialGradient id={ids.blush}>
          <stop offset="0" stopColor={C.burgundy} stopOpacity="0.5" />
          <stop offset="1" stopColor={C.burgundy} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.shade}>
          <stop offset="0" stopColor={C.cocoa} stopOpacity="0.32" />
          <stop offset="1" stopColor={C.cocoa} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.shine}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {sit || shown === "jump" ? null : (
        <ellipse cx="60" cy="127" rx="29" ry="5" fill={`url(#${ids.shade})`} />
      )}
      <g transform={shown === "point" ? "rotate(-12 60 125)" : undefined}>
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
        {sit ? null : (
          <>
            <ellipse
              cx="49"
              cy="122"
              rx="9"
              ry="4.5"
              fill={`url(#${ids.fur})`}
            />
            <ellipse
              cx="71"
              cy="122"
              rx="9"
              ry="4.5"
              fill={`url(#${ids.fur})`}
            />
          </>
        )}
        {/* He breathes: body, arms and head rise a touch and settle. */}
        <g className="coco-breathe">
          {/* His neck, behind his body: head and body stay joined while he
              breathes and tilts. */}
          <ellipse cx="60" cy="82" rx="13" ry="9" fill={`url(#${ids.fur})`} />
          <ellipse cx="60" cy="102" rx="21" ry="20" fill={`url(#${ids.fur})`} />
          <ellipse
            cx="60"
            cy="106"
            rx="13"
            ry="13"
            fill={`url(#${ids.face})`}
          />
          {sit
            ? // Sitting on an edge: his legs hang well over it and swing, big
              // feet with pale soles, so they show below the header's edge.
              [48, 72].map((x, i) => (
                <g key={x} className={i ? "coco-swing-r" : "coco-swing-l"}>
                  <rect
                    x={x - 5.5}
                    y="106"
                    width="11"
                    height="30"
                    rx="5.5"
                    fill={`url(#${ids.fur})`}
                  />
                  <ellipse
                    cx={x}
                    cy="138"
                    rx="10.5"
                    ry="6.5"
                    fill={`url(#${ids.face})`}
                    stroke={FUR}
                    strokeWidth="2"
                  />
                </g>
              ))
            : null}
          <Arms mood={shown} />
          {/* His head drifts a little, as a head does (D-115). */}
          <g className="coco-head">
            <g
              className={shown === "curious" ? "coco-tilt" : undefined}
              // Pointing, he leans his head towards the card.
              transform={shown === "point" ? "rotate(-6 60 82)" : undefined}
            >
              {/* Ears twitch now and then, each on its own beat. */}
              <g className="coco-ear-l">
                <circle cx="31" cy="50" r="11" fill={`url(#${ids.fur})`} />
                <circle cx="31" cy="50" r="6" fill={`url(#${ids.ear})`} />
              </g>
              <g className="coco-ear-r">
                <circle cx="89" cy="50" r="11" fill={`url(#${ids.fur})`} />
                <circle cx="89" cy="50" r="6" fill={`url(#${ids.ear})`} />
              </g>
              <circle cx="60" cy="52" r="28" fill={`url(#${ids.fur})`} />
              {/* A tuft on top, and light catching his crown. */}
              <path
                d="M50 27C51 18 56 16 59 23C61 15 68 16 69 27Z"
                fill={`url(#${ids.fur})`}
              />
              <ellipse
                cx="50"
                cy="36"
                rx="14"
                ry="8"
                fill={`url(#${ids.shine})`}
              />
              <circle cx="50" cy="52" r="11" fill={`url(#${ids.face})`} />
              <circle cx="70" cy="52" r="11" fill={`url(#${ids.face})`} />
              <ellipse
                cx="60"
                cy="66"
                rx="17"
                ry="13"
                fill={`url(#${ids.face})`}
              />
              <ellipse
                cx="56"
                cy="60"
                rx="8"
                ry="4"
                fill={`url(#${ids.shine})`}
              />
              <Eyes mood={shown} wow={wow} ids={ids} />
              <ellipse cx="57" cy="63" rx="1.5" ry="1.2" fill={INK} />
              <ellipse cx="63" cy="63" rx="1.5" ry="1.2" fill={INK} />
              <ellipse
                cx="42"
                cy="66"
                rx="6"
                ry="4"
                fill={`url(#${ids.blush})`}
              />
              <ellipse
                cx="78"
                cy="66"
                rx="6"
                ry="4"
                fill={`url(#${ids.blush})`}
              />
              <Mouth mood={shown} wow={wow} />
            </g>
          </g>
        </g>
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
