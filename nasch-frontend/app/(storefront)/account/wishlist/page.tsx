import type { Metadata } from "next";
import { MyWishlist } from "@/components/catalogue/my-wishlist";
import { WithStore } from "@/components/store-provider";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.saved.wishlist,
    robots: { index: false },
  };
}

export default async function Page() {
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {t.saved.wishlist}
      </h1>
      <WithStore>
        <MyWishlist />
      </WithStore>
    </main>
  );
}
