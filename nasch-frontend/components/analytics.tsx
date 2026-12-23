"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { pageView, track } from "@/lib/analytics/client";
import type { BrowserEvent, EventProps } from "@/lib/analytics/core";

/** Records a page view for every storefront route the visitor sees. */
export function PageViews({ locale }: { locale: "bn" | "en" }) {
  const pathname = usePathname();
  useEffect(() => {
    pageView(pathname, locale);
  }, [pathname, locale]);
  return null;
}

/** Records one event when it first renders (a product seen, a list shown). */
export function TrackOnView({
  name,
  ...props
}: { name: BrowserEvent } & EventProps) {
  const key = JSON.stringify(props);
  useEffect(() => {
    track(name, JSON.parse(key) as EventProps);
  }, [name, key]);
  return null;
}
