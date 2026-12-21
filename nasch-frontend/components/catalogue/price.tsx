import { formatMoney } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Price({
  price,
  compareAt,
  from,
  fromLabel,
  locale,
  className,
}: {
  price: string | null;
  compareAt?: string | null;
  from?: boolean;
  fromLabel?: string;
  locale: Locale;
  className?: string;
}) {
  if (!price) return null;
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      {from && fromLabel ? (
        <span className="text-sm text-cocoa/70">{fromLabel}</span>
      ) : null}
      <span className="font-semibold text-cocoa">
        {formatMoney(price, locale)}
      </span>
      {compareAt ? (
        <s
          className="text-sm text-cocoa/60"
          aria-label={formatMoney(compareAt, locale)}
        >
          {formatMoney(compareAt, locale)}
        </s>
      ) : null}
    </p>
  );
}
