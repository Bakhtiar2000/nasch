import { Suspense } from "react";
import { ProductEditor } from "@/components/admin/product-editor";

async function Editor({ params }: PageProps<"/[lang]/admin/products/[id]">) {
  const { id } = await params;
  return <ProductEditor id={id} />;
}

export default function Page(props: PageProps<"/[lang]/admin/products/[id]">) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      <Editor {...props} />
    </Suspense>
  );
}
