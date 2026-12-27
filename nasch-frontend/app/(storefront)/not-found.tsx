import Link from "next/link";
import { Mascot } from "@/components/delight/mascot";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/messages";

/** A page that is not there (or moved without a redirect): Chunk looks puzzled. */
export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center py-16 text-center">
      <Mascot mood="curious" size={150} className="mascot-enter" />
      <p className="eyebrow mt-8 text-burgundy">404</p>
      <h1 className="mt-3 text-balance font-display text-5xl font-semibold tracking-tight">
        {t.delight.mascotLost}
      </h1>
      <p className="mt-4 text-lg text-cocoa/80">{t.shop.notFound}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link href="/shop">{t.shop.backToShop}</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/">{t.nav.home}</Link>
        </Button>
      </div>
    </main>
  );
}
