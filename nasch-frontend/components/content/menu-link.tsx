import Link from "next/link";
import { isExternal } from "@/lib/content/menu";
import type { MenuLink as Item } from "@/lib/content/types";

/** One header or footer link staff set (D-58). */
export function MenuLink({
  item,
  className,
}: {
  item: Item;
  className?: string;
}) {
  return isExternal(item.href) ? (
    <a href={item.href} rel="noopener noreferrer" className={className}>
      {item.label}
    </a>
  ) : (
    <Link href={item.href} className={className}>
      {item.label}
    </Link>
  );
}
