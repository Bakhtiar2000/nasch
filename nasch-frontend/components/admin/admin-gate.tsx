"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { localePath } from "@/lib/i18n";
import { isStaff } from "@/lib/permissions";
import { useAppSelector } from "@/lib/store/hooks";

/**
 * Keeps the console off-screen for anyone who is not staff. This is a
 * convenience, not security: the access token is in memory, so the server
 * cannot gate the page — every admin API route enforces its own permission.
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { user, status } = useAppSelector((s) => s.auth);
  const isInvite = pathname.endsWith("/admin/accept-invite");

  useEffect(() => {
    if (isInvite || status !== "anonymous") return;
    router.replace(
      `${localePath(locale, "/login")}?next=${encodeURIComponent(pathname.replace(/^\/en(?=\/|$)/, "") || "/admin")}`,
    );
  }, [status, isInvite, router, locale, pathname]);

  if (isInvite) return <>{children}</>;
  if (status === "loading" || status === "anonymous")
    return <p role="status">{t.common.loading}</p>;
  if (!isStaff(user))
    return (
      <p role="alert" className="text-burgundy">
        {t.admin.forbidden}
      </p>
    );
  return <>{children}</>;
}
