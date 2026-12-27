import { siteConfig } from "@/site.config";

/**
 * A little truffle hops from `from` (the button that added something) into
 * the header basket. Pure decoration: no element is left behind, nothing
 * waits for it, and it never runs for visitors who ask for reduced motion.
 */
export function truffleHop(from: Element | null) {
  if (!siteConfig.delight.truffleToBasket || !from) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // The visible basket (the header has one per breakpoint at most).
  const target = [...document.querySelectorAll("[data-basket-icon]")].find(
    (el) => (el as HTMLElement).offsetParent !== null,
  );
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const size = 22;
  const x0 = a.left + a.width / 2 - size / 2;
  const y0 = a.top + a.height / 2 - size / 2;
  const dx = b.left + b.width / 2 - size / 2 - x0;
  const dy = b.top + b.height / 2 - size / 2 - y0;
  // Arc height: always rises above both ends.
  const lift = Math.min(-120, dy - 90);

  const dot = document.createElement("span");
  dot.setAttribute("aria-hidden", "true");
  Object.assign(dot.style, {
    position: "fixed",
    left: `${x0}px`,
    top: `${y0}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "9999px",
    zIndex: "60",
    pointerEvents: "none",
    background:
      "radial-gradient(circle at 35% 30%, color-mix(in oklab, var(--brand-caramel) 70%, white) 0 12%, var(--brand-cocoa) 55%, color-mix(in oklab, var(--brand-cocoa) 70%, black))",
    boxShadow: "0 6px 14px -4px rgb(0 0 0 / 0.45)",
  });
  document.body.appendChild(dot);

  // A parabola sampled into keyframes; it shrinks as it drops in.
  const steps = 14;
  const frames: Keyframe[] = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const x = dx * t;
    const y = dy * t + lift * 4 * t * (1 - t);
    const s = 1 - 0.55 * t * t;
    return {
      transform: `translate(${x}px, ${y}px) scale(${s}) rotate(${t * 540}deg)`,
    };
  });
  frames[steps].opacity = 0.2;
  const anim = dot.animate(frames, {
    duration: 760,
    easing: "cubic-bezier(0.45, 0, 0.55, 1)",
  });
  anim.onfinish = anim.oncancel = () => dot.remove();
}
