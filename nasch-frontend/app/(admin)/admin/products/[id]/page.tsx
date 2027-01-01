import { Suspense } from "react";
import { ProductEditor } from "@/components/admin/product-editor";
import { Loading } from "@/components/ui/loading";

async function Editor({ params }: PageProps<"/admin/products/[id]">) {
  const { id } = await params;
  return <ProductEditor id={id} />;
}

export default function Page(props: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Editor {...props} />
    </Suspense>
  );
}
