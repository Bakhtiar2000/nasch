import { Suspense } from "react";
import { QuotePrint } from "@/components/admin/quote-print";
import { Loading } from "@/components/ui/loading";

async function Sheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuotePrint id={id} />;
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Sheet {...props} />
    </Suspense>
  );
}
