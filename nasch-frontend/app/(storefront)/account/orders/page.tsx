import type { Metadata } from "next";
import { MyOrders } from "@/components/cart/my-orders";
import { WithStore } from "@/components/store-provider";
import Link from "next/link";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.order.myOrders,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {t.order.myOrders}
      </h1>
      <WithStore>
        <MyOrders />
      </WithStore>
      <p className="mt-8 text-sm">
        <Link className="text-burgundy underline" href="/account/preferences">
          {t.newsletter.preferences}
        </Link>
      </p>
    </main>
  );
}
