import type { Metadata } from "next";
import { OrderPanel } from "@/components/cart/order-panel";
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
    <main>
      <WithStore>
        <OrderPanel />
      </WithStore>
    </main>
  );
}
