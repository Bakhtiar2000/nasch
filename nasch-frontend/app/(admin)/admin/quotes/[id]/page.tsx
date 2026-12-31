import { Suspense } from "react";
import { QuotePrint } from "@/components/admin/quote-print";

async function Sheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuotePrint id={id} />;
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Sheet {...props} />
    </Suspense>
  );
}
