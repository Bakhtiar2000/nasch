import { TrackOnView } from "@/components/analytics";
import type { Metadata } from "next";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { WithStore } from "@/components/store-provider";
import { PageHeader } from "@/components/page-header";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.checkout.title,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    <main>
      <PageHeader
        title={t.checkout.title}
        crumbs={[
          { label: t.nav.cart, href: "/cart" },
          { label: t.checkout.title, href: "/checkout" },
        ]}
      />
      <TrackOnView name="begin_checkout" />
      <WithStore>
        <CheckoutForm />
      </WithStore>
    </main>
  );
}
