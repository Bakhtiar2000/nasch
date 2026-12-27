import { TrackOnView } from "@/components/analytics";
import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { PageHeader } from "@/components/page-header";
import { WithStore } from "@/components/store-provider";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.cart.title,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    <main>
      <PageHeader
        title={t.cart.title}
        crumbs={[{ label: t.nav.cart, href: "/cart" }]}
        pageKey="cart"
      />
      <TrackOnView name="view_cart" />
      <WithStore>
        <CartView />
      </WithStore>
    </main>
  );
}
