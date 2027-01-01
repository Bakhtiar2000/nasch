import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ReferralProgramme } from "@/components/referral-programme";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.referral.title,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <PageHeader
        title={t.referral.title}
        crumbs={[{ label: t.referral.title, href: "/account/referral" }]}
        pageKey="account"
      />
      <ReferralProgramme />
    </main>
  );
}
