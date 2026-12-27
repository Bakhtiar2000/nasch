import type { Metadata } from "next";
import { MarketingPreferences } from "@/components/newsletter";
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
    <main>
      <PageHeader
        title={t.newsletter.preferences}
        crumbs={[
          { label: t.newsletter.preferences, href: "/account/preferences" },
        ]}
        pageKey="account"
      />
      <MarketingPreferences />
    </main>
  );
}
