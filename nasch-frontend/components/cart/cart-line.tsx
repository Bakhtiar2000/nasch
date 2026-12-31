"use client";

import Link from "next/link";
import { ProductImage } from "@/components/catalogue/product-image";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { CartLine as Line } from "@/lib/cart/types";
import { formatMoney } from "@/lib/format";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";

/**
 * One basket line: picture, name, price, quantity and remove. Shared by the
 * basket page and the basket drawer (`compact`: a smaller picture).
 */
export function CartLine({
  line: l,
  onQuantity,
  onRemove,
  compact = false,
}: {
  line: Line;
  onQuantity: (variantId: string, quantity: number) => void;
  onRemove: (line: Line) => void;
  compact?: boolean;
}) {
  const max = Math.min(10, l.stock ?? 10);
  const problem = l.problem
    ? t.cart.problem[l.problem].replace("{n}", String(l.stock ?? 0))
    : null;
  return (
    <li className={cn("flex gap-4", compact ? "py-4" : "py-5")}>
      <ProductImage
        src={l.imageUrl}
        alt={l.name}
        sizes={compact ? "72px" : "96px"}
        className={cn(
          "shrink-0",
          compact ? "size-18 rounded-xl" : "size-24 rounded-2xl",
        )}
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/product/${l.slug}`}
              className="font-medium hover:underline"
            >
              {l.name}
            </Link>
            {l.variantLabel ? (
              <p className="text-sm text-cocoa/70">{l.variantLabel}</p>
            ) : null}
          </div>
          <p className="shrink-0 font-medium">{formatMoney(l.lineTotal)}</p>
        </div>
        <p className="text-sm text-cocoa/70">{formatMoney(l.unitPrice)}</p>
        {problem ? (
          <p role="alert" className="text-sm font-medium text-burgundy">
            {problem}
            {l.problem === "REDUCED" ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => onQuantity(l.variantId, l.quantity)}
              >
                {t.cart.setTo.replace("{n}", String(l.quantity))}
              </Button>
            ) : null}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          {l.problem === "UNAVAILABLE" ||
          l.problem === "OUT_OF_STOCK" ? null : (
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">
                {t.cart.quantity}: {l.name}
              </span>
              <Select
                value={Math.min(l.quantity, max)}
                onChange={(e) =>
                  onQuantity(l.variantId, Number(e.target.value))
                }
                className="h-9 w-20"
              >
                {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onRemove(l)}
          >
            {t.cart.remove}
            <span className="sr-only"> {l.name}</span>
          </Button>
        </div>
      </div>
    </li>
  );
}
