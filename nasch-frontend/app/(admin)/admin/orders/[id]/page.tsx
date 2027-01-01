import { Suspense } from "react";
import { OrderDetail } from "@/components/admin/order-desk";
import { Loading } from "@/components/ui/loading";

async function Detail({ params }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}

export default function Page(props: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Detail {...props} />
    </Suspense>
  );
}
