import { cn } from "@/lib/utils";

const WIDTHS = ["w-full", "w-11/12", "w-4/5", "w-full", "w-3/4", "w-5/6"];

/**
 * A placeholder shaped like the rows about to arrive, so the page does not
 * jump when they do. Screen readers hear "Loading…". The shimmer stops for
 * people who ask for reduced motion.
 */
export function Loading({
  rows = 4,
  label = "Loading…",
  className,
}: {
  rows?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div role="status" className={cn("space-y-3 py-1", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          aria-hidden
          className={cn(
            "h-9 animate-pulse rounded-md bg-biscuit/50 motion-reduce:animate-none",
            WIDTHS[i % WIDTHS.length],
          )}
        />
      ))}
    </div>
  );
}
