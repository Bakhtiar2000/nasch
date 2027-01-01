import type { Metadata } from "next";
import { MarketingPreferences } from "@/components/newsletter";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.newsletter.preferences,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <PageHeader
        title={t.newsletter.preferences}
        crumbs={[
          { label: t.newsletter.preferences, href: "/account/preferences" },
        ]}
        pageKey="account"
      />
      <MarketingPreferences />
      <p className="mt-8 text-sm">
        <Link className="text-burgundy underline" href="/account/occasions">
          {t.occasions.title}
        </Link>
        <Link className="text-burgundy underline" href="/account/referral">
          {t.referral.title}
        </Link>
      </p>
    </main>
  );
}
