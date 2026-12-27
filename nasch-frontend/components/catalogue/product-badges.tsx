import { Award, Clock, Gift, Sparkles } from "lucide-react";
import {
  BADGE_LABEL,
  orderBadges,
  type ProductBadge,
} from "@/lib/catalogue/badges";
import { cn } from "@/lib/utils";

const STYLE: Record<ProductBadge, { icon: typeof Award; className: string }> = {
  BEST_SELLER: { icon: Award, className: "bg-gold text-cocoa" },
  NEW_ARRIVAL: { icon: Sparkles, className: "bg-ivory text-cocoa" },
  LIMITED_EDITION: { icon: Clock, className: "bg-cocoa text-ivory" },
  GIFT_PICK: { icon: Gift, className: "bg-cream text-burgundy" },
};

/** The labels staff gave a product (D-73), as small chips with a slow sheen. */
export function ProductBadges({
  badges,
  max,
  className,
  size = "sm",
}: {
  badges: readonly string[] | undefined;
  /** Cards show the first few; the product page shows all. */
  max?: number;
  className?: string;
  size?: "sm" | "md";
}) {
  const list = orderBadges(badges).slice(0, max);
  if (!list.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {list.map((b, i) => {
        const { icon: Icon, className: tone } = STYLE[b];
        return (
          <li
            key={b}
            className={cn(
              "badge-shine inline-flex animate-pop-in items-center gap-1 rounded-full font-semibold uppercase tracking-wider shadow-soft",
              size === "sm"
                ? "px-2.5 py-1 text-[0.65rem]"
                : "px-3 py-1.5 text-xs",
              tone,
            )}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <Icon
              aria-hidden
              className={size === "sm" ? "size-3" : "size-3.5"}
            />
            {BADGE_LABEL[b]}
          </li>
        );
      })}
    </ul>
  );
}
