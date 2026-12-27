import { TrackOnView } from "@/components/analytics";
import type { Metadata } from "next";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { WithStore } from "@/components/store-provider";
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
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {t.checkout.title}
      </h1>
      <TrackOnView name="begin_checkout" />
      <WithStore>
        <CheckoutForm />
      </WithStore>
    </main>
  );
}
