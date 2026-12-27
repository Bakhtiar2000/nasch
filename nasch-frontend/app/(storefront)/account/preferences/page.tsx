import type { Metadata } from "next";
import { MarketingPreferences } from "@/components/newsletter";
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
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {t.newsletter.preferences}
      </h1>
      <MarketingPreferences />
    </main>
  );
}
