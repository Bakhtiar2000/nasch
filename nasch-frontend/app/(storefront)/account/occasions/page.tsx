import type { Metadata } from "next";
import { OccasionReminders } from "@/components/occasion-reminders";
import { PageHeader } from "@/components/page-header";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.occasions.title,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <PageHeader
        title={t.occasions.title}
        crumbs={[{ label: t.occasions.title, href: "/account/occasions" }]}
        pageKey="account"
      />
      <OccasionReminders />
    </main>
  );
}
