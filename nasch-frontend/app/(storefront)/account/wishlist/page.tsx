import type { Metadata } from "next";
import { MyWishlist } from "@/components/catalogue/my-wishlist";
import { WithStore } from "@/components/store-provider";
import { PageHeader } from "@/components/page-header";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.saved.wishlist,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    // Personal details: hidden from session recordings (D-114).
    <main data-clarity-mask="true">
      <PageHeader
        title={t.saved.wishlist}
        crumbs={[{ label: t.saved.wishlist, href: "/account/wishlist" }]}
        pageKey="account"
      />
      <WithStore>
        <MyWishlist />
      </WithStore>
    </main>
  );
}
