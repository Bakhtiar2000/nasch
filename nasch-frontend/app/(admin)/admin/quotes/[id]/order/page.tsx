import { Suspense } from "react";
import { QuoteOrder } from "@/components/admin/quote-order";

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuoteOrder id={id} />;
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Form {...props} />
    </Suspense>
  );
}
