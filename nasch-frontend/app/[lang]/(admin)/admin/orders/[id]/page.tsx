import { Suspense } from "react";
import { OrderDetail } from "@/components/admin/order-desk";

async function Detail({ params }: PageProps<"/[lang]/admin/orders/[id]">) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}

export default function Page(props: PageProps<"/[lang]/admin/orders/[id]">) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Detail {...props} />
    </Suspense>
  );
}
