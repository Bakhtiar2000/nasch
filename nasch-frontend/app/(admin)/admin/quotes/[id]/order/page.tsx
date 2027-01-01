import { Suspense } from "react";
import { QuoteOrder } from "@/components/admin/quote-order";
import { Loading } from "@/components/ui/loading";

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuoteOrder id={id} />;
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Form {...props} />
    </Suspense>
  );
}
