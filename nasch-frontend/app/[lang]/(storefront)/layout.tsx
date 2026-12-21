import { SiteHeader } from "@/components/site-header";
import { WithStore } from "@/components/store-provider";

export default function StorefrontLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <WithStore
        fallback={<div className="h-16 border-b border-biscuit bg-ivory" />}
      >
        <SiteHeader />
      </WithStore>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        {children}
      </div>
    </>
  );
}
