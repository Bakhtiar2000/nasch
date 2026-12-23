import { Suspense } from "react";
import { OrderPrint } from "@/components/admin/order-print";

async function Sheet({ params }: PageProps<"/[lang]/admin/orders/[id]/print">) {
  const { id } = await params;
  return <OrderPrint id={id} />;
}

export default function Page(
  props: PageProps<"/[lang]/admin/orders/[id]/print">,
) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Sheet {...props} />
    </Suspense>
  );
}
