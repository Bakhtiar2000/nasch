"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CartLink } from "@/components/cart/cart-link";
import { SearchBox } from "@/components/catalogue/search-box";
import { useLocale } from "@/components/locale-provider";
import { localePath } from "@/lib/i18n";
import { isStaff } from "@/lib/permissions";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import { useLogoutMutation } from "@/lib/store/auth-api";
import { signedOut } from "@/lib/store/auth-slice";
import { baseApi } from "@/lib/store/base-api";

/** The same page in the other language. */
function otherLocalePath(pathname: string): string {
  return pathname === "/en"
    ? "/"
    : pathname.startsWith("/en/")
      ? pathname.slice(3)
      : `/en${pathname === "/" ? "" : pathname}`;
}

export function SiteHeader() {
  const { t, locale } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, status } = useAppSelector((s) => s.auth);
  const [logout] = useLogoutMutation();

  const signOut = async () => {
    await logout()
      .unwrap()
      .catch(() => undefined);
    dispatch(signedOut());
    dispatch(baseApi.util.resetApiState());
    router.replace(localePath(locale, "/"));
  };

  return (
    <header className="border-b border-biscuit bg-ivory print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link
          href={localePath(locale, "/")}
          className="font-display text-2xl font-semibold tracking-wide text-cocoa"
        >
          {t.brand}
        </Link>
        {pathname.includes("/admin") ? null : (
          <div className="hidden flex-1 justify-center px-6 md:flex">
            <SearchBox />
          </div>
        )}
        <nav className="flex items-center gap-2" aria-label="Main">
          <Button asChild variant="ghost" size="sm">
            <Link
              href={otherLocalePath(pathname)}
              hrefLang={locale === "bn" ? "en" : "bn"}
              lang={locale === "bn" ? "en" : "bn"}
            >
              {t.common.language}
            </Link>
          </Button>
          {pathname.includes("/admin") ? null : (
            <Button asChild variant="ghost" size="sm">
              <Link href={localePath(locale, "/custom-orders")}>
                {t.inquiry.nav}
              </Link>
            </Button>
          )}
          {pathname.includes("/admin") ? null : <CartLink />}
          {status === "loading" ? null : user ? (
            <>
              {isStaff(user) ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href={localePath(locale, "/admin")}>{t.nav.admin}</Link>
                </Button>
              ) : null}
              <Button asChild variant="ghost" size="sm">
                <Link href={localePath(locale, "/account/wishlist")}>
                  {t.saved.wishlist}
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href={localePath(locale, "/account/orders")}>
                  {t.order.myOrders}
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={signOut}>
                {t.nav.signOut}
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href={localePath(locale, "/login")}>{t.nav.signIn}</Link>
              </Button>
              <Button asChild size="sm">
                <Link href={localePath(locale, "/register")}>
                  {t.nav.register}
                </Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
