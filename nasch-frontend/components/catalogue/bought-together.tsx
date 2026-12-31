import { ProductCard } from "@/components/catalogue/product-card";
import { getBoughtTogether } from "@/lib/catalogue/server";
import { t } from "@/lib/messages";

/**
 * Products several customers bought with this one (M-72, D-104), rendered on
 * the server. Nothing is shown until real orders say so: no filler.
 */
export async function BoughtTogether({ slug }: { slug: string }) {
  const cards = await getBoughtTogether(slug).catch(() => []);
  if (!cards.length) return null;
  return (
    <section aria-labelledby="together-title" className="reveal mt-20">
      <h2
        id="together-title"
        className="mb-6 font-display text-3xl font-semibold"
      >
        {t.shop.together}
      </h2>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4">
        {cards.map((p) => (
          <ProductCard key={p.id} p={p} t={t} />
        ))}
      </ul>
    </section>
  );
}
