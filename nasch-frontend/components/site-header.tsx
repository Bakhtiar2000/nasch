"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Search, User, X } from "lucide-react";
import { CartLink } from "@/components/cart/cart-link";
import { SearchBox } from "@/components/catalogue/search-box";
import { RainRope } from "@/components/delight/rain-rope";
import { BRAND_ART } from "@/lib/brand";
import { isStaff } from "@/lib/permissions";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import { useLogoutMutation } from "@/lib/store/auth-api";
import { signedOut } from "@/lib/store/auth-slice";
import { baseApi } from "@/lib/store/base-api";
import { cn } from "@/lib/utils";
import { t } from "@/lib/messages";
import { siteConfig } from "@/site.config";

const ICON_BTN =
  "wiggle-hover inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-sm sm:px-3 font-medium text-cocoa transition-[background-color,transform] duration-300 ease-soft hover:bg-biscuit/35 active:scale-95 focus-visible:outline-2 focus-visible:outline-burgundy";

/** The logo's wordmark (D-88). Also the fallback while the header's store loads. */
export function Wordmark() {
  const art = BRAND_ART.wordmark;
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 shrink-0 items-center rounded-md transition-transform duration-300 ease-soft hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy"
    >
      <Image
        src={art.src}
        width={art.width}
        height={art.height}
        alt={siteConfig.brand.name}
        unoptimized
        loading="eager"
        className="h-9 w-auto sm:h-10 md:h-11"
      />
    </Link>
  );
}

/** The header's shape before the store is ready: the same height, so nothing shifts. */
export function HeaderFallback() {
  return (
    <div className="site-header sticky top-0 z-40 border-b border-biscuit/50 bg-ivory/80 backdrop-blur-xl print:hidden">
      <div
        data-chunk-seat="logo"
        className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6 md:h-[4.5rem]"
      >
        <Wordmark />
      </div>
      <div className="h-11 border-t border-biscuit/40 lg:hidden" />
    </div>
  );
}

function AccountMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);
  const [logout] = useLogoutMutation();
  const menu = useRef<HTMLDetailsElement>(null);

  // Close on a click elsewhere, on Escape, and after choosing a link.
  useEffect(() => {
    const el = menu.current;
    if (!el) return;
    const onDoc = (e: MouseEvent) => {
      if (!el.contains(e.target as Node)) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [pathname]);

  if (!user) return null;
  const signOut = async () => {
    await logout()
      .unwrap()
      .catch(() => undefined);
    dispatch(signedOut());
    dispatch(baseApi.util.resetApiState());
    router.replace("/");
  };
  const item =
    "block rounded-xl px-3 py-2 text-sm text-cocoa transition-colors hover:bg-biscuit/30";
  const first = user.fullName?.split(" ")[0];
  return (
    <details ref={menu} className="group relative">
      <summary
        className={cn(
          ICON_BTN,
          "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
        )}
      >
        <User aria-hidden className="size-[1.15rem]" />
        <span className="hidden max-w-24 truncate lg:inline">
          {first || t.nav.account}
        </span>
        <span className="sr-only lg:hidden">{t.nav.account}</span>
        <ChevronDown
          aria-hidden
          className="size-3.5 transition-transform duration-300 group-open:rotate-180"
        />
      </summary>
      <div className="menu-panel absolute end-0 z-50 mt-2 w-56 rounded-2xl border border-biscuit/60 bg-ivory p-2 shadow-lift">
        {isStaff(user) ? (
          <Link href="/admin" className={item}>
            {t.nav.admin}
          </Link>
        ) : null}
        <Link href="/account/orders" className={item}>
          {t.order.myOrders}
        </Link>
        <Link href="/account/wishlist" className={item}>
          {t.saved.wishlist}
        </Link>
        <Link href="/account/preferences" className={item}>
          {t.newsletter.preferences}
        </Link>
        <div className="my-1 h-px bg-biscuit/50" />
        <button
          type="button"
          onClick={signOut}
          className={cn(item, "w-full text-start")}
        >
          {t.nav.signOut}
        </button>
      </div>
    </details>
  );
}

/**
 * The storefront header: wordmark, the main links (rendered on the server and
 * passed in as `nav`), search, account and basket. It sticks to the
 * top and gains a soft shadow once the page scrolls (globals.css).
 */
export function SiteHeader({ nav }: { nav?: React.ReactNode }) {
  const pathname = usePathname();
  const { user, status } = useAppSelector((s) => s.auth);
  const [searching, setSearching] = useState(false);
  const admin = pathname.includes("/admin");

  return (
    <header className="site-header sticky top-0 z-40 border-b border-biscuit/50 bg-ivory/80 backdrop-blur-xl backdrop-saturate-150 print:hidden">
      {/* Chunk sits on this row's lower edge, beside the wordmark (D-107). */}
      <div
        data-chunk-seat="logo"
        className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-6 sm:px-6 md:h-[4.5rem]"
      >
        <div className="flex flex-1 items-center">
          <Wordmark />
        </div>
        {admin ? null : (
          <div className="hidden justify-center lg:flex">{nav}</div>
        )}
        <div className="flex flex-1 items-center justify-end gap-0.5 sm:gap-1">
          {admin ? null : (
            <>
              <div className="hidden w-48 transition-[width] duration-500 ease-soft focus-within:w-72 xl:block">
                <SearchBox />
              </div>
              <button
                type="button"
                className={cn(ICON_BTN, "xl:hidden")}
                aria-expanded={searching}
                aria-controls="header-search"
                onClick={() => setSearching((s) => !s)}
              >
                {searching ? (
                  <X aria-hidden className="size-[1.15rem]" />
                ) : (
                  <Search aria-hidden className="size-[1.15rem]" />
                )}
                <span className="sr-only">{t.shop.search}</span>
              </button>
            </>
          )}
          {status === "loading" ? null : user ? (
            <AccountMenu />
          ) : (
            <Link href="/login" className={ICON_BTN}>
              <User aria-hidden className="size-[1.15rem] sm:hidden" />
              <span className="max-sm:sr-only">{t.nav.signIn}</span>
            </Link>
          )}
          {admin ? null : <CartLink />}
        </div>
      </div>
      {admin ? null : (
        <>
          {searching ? (
            <div
              id="header-search"
              className="animate-pop-in border-t border-biscuit/40 px-4 py-3 xl:hidden"
            >
              <SearchBox autoFocus onDone={() => setSearching(false)} />
            </div>
          ) : null}
          <div className="flex h-11 items-center border-t border-biscuit/40 ps-4 sm:ps-6 lg:hidden">
            {nav}
          </div>
          {/* The rain rope hangs from the header's lower edge, top right (D-78). */}
          <div className="pointer-events-none absolute inset-x-0 top-full h-0">
            <div className="relative mx-auto h-0 max-w-7xl">
              <RainRope />
            </div>
          </div>
        </>
      )}
    </header>
  );
}
