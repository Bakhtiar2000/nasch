"use client";

import { BlocklistDesk } from "@/components/admin/blocklist-desk";
import { can } from "@/lib/permissions";
import { useAppSelector } from "@/lib/store/hooks";

/** The blocklist page; managing it needs `orders.manage` (the API checks again). */
export function BlocklistPage() {
  const user = useAppSelector((s) => s.auth.user);
  return <BlocklistDesk mayManage={can(user, "orders.manage")} />;
}
