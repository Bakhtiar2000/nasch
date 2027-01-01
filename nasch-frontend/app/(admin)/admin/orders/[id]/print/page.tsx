import { Suspense } from "react";
import { OrderPrint } from "@/components/admin/order-print";
import { Loading } from "@/components/ui/loading";

async function Sheet({ params }: PageProps<"/admin/orders/[id]/print">) {
  const { id } = await params;
  return <OrderPrint id={id} />;
}

export default function Page(props: PageProps<"/admin/orders/[id]/print">) {
  return (
    <Suspense fallback={<Loading />}>
      <Sheet {...props} />
    </Suspense>
  );
}
