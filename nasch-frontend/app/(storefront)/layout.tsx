import { Suspense } from "react";
import { PageViews } from "@/components/analytics";
import { ConsentBanner } from "@/components/consent-banner";
import { CocoaFlurry } from "@/components/delight/cocoa-flurry";
import { RuntimeOnly } from "@/components/runtime-only";
import { HeaderFallback, SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { WithStore } from "@/components/store-provider";

function Header() {
  return (
    <WithStore fallback={<HeaderFallback />}>
      <SiteHeader
        nav={
          <Suspense fallback={null}>
            <RuntimeOnly>
              <SiteNav />
            </RuntimeOnly>
          </Suspense>
        }
      />
    </WithStore>
  );
}

export default function StorefrontLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense
        fallback={<div className="h-[6.75rem] md:h-[7.25rem] lg:h-[4.5rem]" />}
      >
        <Header />
      </Suspense>
      <Suspense fallback={null}>
        <PageViews />
      </Suspense>
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 pb-10 pt-8 sm:px-6">
        {children}
      </div>
      <Suspense fallback={null}>
        <SiteFooter />
      </Suspense>
      <ConsentBanner />
      <CocoaFlurry />
    </>
  );
}
