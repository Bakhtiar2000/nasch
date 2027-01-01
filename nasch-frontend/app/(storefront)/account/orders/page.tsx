import type { Metadata } from "next";
import { MyOrders } from "@/components/cart/my-orders";
import { WithStore } from "@/components/store-provider";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.order.myOrders,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <PageHeader
        title={t.order.myOrders}
        crumbs={[{ label: t.order.myOrders, href: "/account/orders" }]}
        pageKey="account"
      />
      <WithStore>
        <MyOrders />
      </WithStore>
      <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link className="text-burgundy underline" href="/account/preferences">
          {t.newsletter.preferences}
        </Link>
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
