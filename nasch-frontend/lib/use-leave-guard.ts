"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { confirmAction } from "./confirm";
import { LEAVE_MESSAGE, leavingHref } from "./leave-guard";

/**
 * While `dirty`, asks before the page is left: a link anywhere on the page
 * (the console menu, the site header) asks in the console's dialog, and a
 * reload, a closed tab or another site gets the browser's own warning.
 *
 * Links are caught on the document in the capture phase, before Next.js's
 * `<Link>` handles them, then followed with the router once confirmed. The
 * browser's Back button is not caught: browsers do not let a page stop it.
 */
export function useLeaveGuard(dirty: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older browsers need a value to show the prompt.
      e.returnValue = "";
    };

    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      const href = leavingHref(e, a, window.location);
      if (!href) return;
      e.preventDefault();
      e.stopPropagation();
      void confirmAction(LEAVE_MESSAGE).then((ok) => {
        if (ok) router.push(href);
      });
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, router]);
}
