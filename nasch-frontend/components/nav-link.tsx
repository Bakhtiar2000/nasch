"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * A header link that knows when its page is open (aria-current + underline).
 * In the phone's sideways-scrolling row, the open page is scrolled into the middle.
 */
export function NavLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const here = pathname === href || pathname.startsWith(`${href}/`);
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = ref.current;
    const row = el?.closest("ul");
    if (!here || !el || !row || row.scrollWidth <= row.clientWidth) return;
    // Only the row moves, never the page.
    row.scrollLeft = el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
  }, [here]);
  return (
    <Link
      ref={ref}
      href={href}
      aria-current={here ? "page" : undefined}
      className={className}
    >
      <span className="link-draw">{children}</span>
    </Link>
  );
}
