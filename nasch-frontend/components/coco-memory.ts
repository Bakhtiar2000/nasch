"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { noteBasket } from "@/lib/coco/memory";
import { updateMemory } from "@/lib/coco/store";
import { siteConfig } from "@/site.config";

/**
 * Keeps Coco's memory of this browser (D-117): every shop page view counts
 * towards a visit, and whether the basket holds something is noted, so next
 * visit he knows one was left. Called by the header's basket button, which
 * is on every shop page and already knows the count. Nothing leaves the browser.
 */
export function useCocoMemory(basketItems: number | null) {
  const path = usePathname();
  useEffect(() => {
    if (siteConfig.delight.mascot) updateMemory((m) => m);
  }, [path]);
  useEffect(() => {
    if (siteConfig.delight.mascot && basketItems !== null)
      updateMemory((m) => noteBasket(m, basketItems > 0));
  }, [basketItems]);
}
