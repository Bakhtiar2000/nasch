import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A turning ring for a wait of a second or two: inside a button while its
 * request runs, or beside a small area refreshing (D-110). Content that is
 * on its way gets the `Loading` placeholder instead, shaped like it. Alone,
 * pass `label` so screen readers hear it; inside a button, the button's
 * `aria-busy` says it and the ring stays hidden.
 */
export function Spinner({
  label,
  className,
}: {
  label?: string;
  className?: string;
}) {
  const ring = (
    <LoaderCircle
      aria-hidden
      className={cn(
        "size-4 shrink-0 animate-spin motion-reduce:animate-none",
        className,
      )}
    />
  );
  if (!label) return ring;
  return (
    <span role="status" className="inline-flex items-center gap-2">
      {ring}
      <span className="sr-only">{label}</span>
    </span>
  );
}
