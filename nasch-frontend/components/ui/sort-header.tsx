import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A column heading that sorts the list (D-109). `dir` is the column's current
 * order, or undefined when the list is sorted by another column; screen
 * readers hear it through `aria-sort`.
 */
export function SortHeader({
  label,
  dir,
  onSort,
  className,
  align = "start",
}: {
  label: string;
  dir: "ascending" | "descending" | undefined;
  onSort: () => void;
  className?: string;
  align?: "start" | "end";
}) {
  const Icon =
    dir === "ascending"
      ? ArrowUp
      : dir === "descending"
        ? ArrowDown
        : ArrowUpDown;
  return (
    <th aria-sort={dir ?? "none"} className={cn("py-2", className)}>
      <button
        type="button"
        onClick={onSort}
        className={cn(
          "inline-flex items-center gap-1 rounded hover:text-cocoa focus-visible:outline-2 focus-visible:outline-burgundy",
          align === "end" && "flex-row-reverse",
          dir && "font-semibold text-cocoa",
        )}
      >
        {label}
        <Icon aria-hidden className={cn("size-3.5", !dir && "opacity-50")} />
      </button>
    </th>
  );
}
