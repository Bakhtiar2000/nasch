import { Suspense } from "react";
import { PageViews } from "@/components/analytics";
import { ReferralCapture } from "@/components/referral-capture";
import { ConsentBanner } from "@/components/consent-banner";
import { CocoaFlurry } from "@/components/delight/cocoa-flurry";
import { RuntimeOnly } from "@/components/runtime-only";
import { HeaderFallback, SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { WithStore } from "@/components/store-provider";
import { WebVitals } from "@/components/web-vitals";
import { WelcomePopup } from "@/components/welcome-popup";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { getPopup } from "@/lib/content/server";

/** The live welcome pop-up (D-75), if staff set one. */
async function Popup() {
  const popup = await getPopup().catch(() => null);
  return popup ? <WelcomePopup popup={popup} /> : null;
}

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
      <WebVitals />
      <ReferralCapture />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 pb-10 pt-8 sm:px-6">
        {children}
      </div>
      <Suspense fallback={null}>
        <SiteFooter />
      </Suspense>
      <Suspense fallback={null}>
        <RuntimeOnly>
          <WhatsAppButton />
          <Popup />
        </RuntimeOnly>
      </Suspense>
      <ConsentBanner />
      <CocoaFlurry />
    </>
  );
}
