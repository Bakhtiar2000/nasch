import { TrackOnView } from "@/components/analytics";
import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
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
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {t.cart.title}
      </h1>
      <TrackOnView name="view_cart" />
      <WithStore>
        <CartView />
      </WithStore>
    </main>
  );
}
