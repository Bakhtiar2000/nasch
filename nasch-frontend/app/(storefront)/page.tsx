import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeSections } from "@/components/home/home-sections";
import { RuntimeOnly } from "@/components/runtime-only";
import { getStoreContact } from "@/lib/settings/server";
import { jsonLdScript, canonical, organizationJsonLd } from "@/lib/seo";

export const metadata: Metadata = { alternates: canonical("/") };

/** Who runs the shop, for search engines (home page only). */
async function OrganizationJsonLd() {
  const store = await getStoreContact();
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: jsonLdScript(organizationJsonLd(store)),
      }}
    />
  );
}

/**
 * The homepage: the sections staff choose and order in the console
 * (Content → Homepage, D-81), drawn by components/home.
 */
export default function Home() {
  return (
    <main>
      <Suspense
        fallback={
          <div
            aria-hidden
            className="full-bleed -mt-8 h-[30rem] bg-cocoa sm:h-[36rem] lg:h-[40rem]"
          />
        }
      >
        <RuntimeOnly>
          <HomeSections />
          <OrganizationJsonLd />
        </RuntimeOnly>
      </Suspense>
    </main>
  );
}
