import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderPanel } from "@/components/cart/order-panel";
import { WithStore } from "@/components/store-provider";
import { Loading } from "@/components/ui/loading";

export const metadata: Metadata = { robots: { index: false } };

async function Content({ params, searchParams }: PageProps<"/order/[number]">) {
  const { number } = await params;
  const { t } = await searchParams;
  // The signed link from the order SMS; anything else is ignored.
  const token =
    typeof t === "string" && /^[A-Za-z0-9_-]{22}$/.test(t) ? t : undefined;
  return (
    <WithStore>
      <OrderPanel
        number={decodeURIComponent(number).toUpperCase()}
        token={token}
      />
    </WithStore>
  );
}

export default function Page(props: PageProps<"/order/[number]">) {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <Suspense fallback={<Loading />}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
