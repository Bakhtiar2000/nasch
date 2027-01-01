import type { Metadata } from "next";
import { OrderPanel } from "@/components/cart/order-panel";
import { PageHeader } from "@/components/page-header";
import { WithStore } from "@/components/store-provider";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.order.trackTitle,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <PageHeader
        title={t.order.trackTitle}
        text={t.order.trackHint}
        crumbs={[{ label: t.nav.track, href: "/track" }]}
        pageKey="track"
      />
      <WithStore>
        <OrderPanel titled />
      </WithStore>
    </main>
  );
}
