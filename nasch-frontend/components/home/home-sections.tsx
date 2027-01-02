import { Suspense } from "react";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { NewsletterSignup } from "@/components/newsletter";
import { RuntimeOnly } from "@/components/runtime-only";
import { WithStore } from "@/components/store-provider";
import { read } from "@/lib/content/home";
import { DEFAULT_HOME, getHome } from "@/lib/content/server";
import { getCocoConfig } from "@/lib/settings/server";
import type { HomeContent, HomeSectionView } from "@/lib/content/types";
import { t } from "@/lib/messages";
import { siteConfig } from "@/site.config";
import { CocoHello } from "./coco-hello";
import { MascotGuide } from "./mascot-guide";
import { HomeHero } from "./hero";
import { GAP, TONE, type Tone } from "./parts";
import {
  CategoriesShelf,
  CollectionsShelf,
  PostsShelf,
  ProductShelf,
  PromosShelf,
} from "./shelves";
import {
  Faq,
  Features,
  Gallery,
  ImageBanner,
  Ribbon,
  Split,
  Story,
  Testimonials,
  TextBlock,
  TilesSection,
} from "./story";

function Section({
  s,
  at,
  home,
  morph,
}: {
  s: HomeSectionView;
  at: number;
  home: HomeContent;
  morph: boolean;
}) {
  const { id, settings } = s;
  switch (s.type) {
    case "hero":
      return (
        <HomeHero settings={settings} heroes={home.heroes} first={at === 0} />
      );
    case "ribbon":
      return (
        <Ribbon
          settings={settings}
          afterHero={home.sections[at - 1]?.type === "hero"}
        />
      );
    case "products":
      return <ProductShelf id={id} settings={settings} morph={morph} />;
    case "collections":
      return <CollectionsShelf id={id} settings={settings} />;
    case "categories":
      return <CategoriesShelf id={id} settings={settings} />;
    case "promos":
      return <PromosShelf id={id} settings={settings} promos={home.promos} />;
    case "split":
      return <Split id={id} settings={settings} />;
    case "story":
      return <Story id={id} settings={settings} />;
    case "tiles":
      return <TilesSection id={id} settings={settings} />;
    case "imageBanner":
      return <ImageBanner id={id} settings={settings} />;
    case "features":
      return <Features id={id} settings={settings} />;
    case "testimonials":
      return <Testimonials id={id} settings={settings} />;
    case "faq":
      return <Faq id={id} settings={settings} />;
    case "text":
      return <TextBlock id={id} settings={settings} />;
    case "gallery":
      return <Gallery id={id} settings={settings} />;
    case "posts":
      return <PostsShelf id={id} settings={settings} posts={home.posts} />;
    case "newsletter": {
      const r = read(settings);
      const tone: Tone = r.pick(
        "tone",
        ["ivory", "cream", "biscuit"] as const,
        "biscuit",
      );
      return (
        <NewsletterSignup
          eyebrow={r.text("eyebrow")}
          title={r.text("title")}
          text={r.text("text")}
          band={TONE[tone].band}
          className={GAP}
        />
      );
    }
    default:
      // A type this storefront does not know yet (a newer API): skip it.
      return null;
  }
}

async function Greeting() {
  const config = await getCocoConfig();
  return (
    <WithStore>
      <CocoHello config={config} />
    </WithStore>
  );
}

/**
 * The homepage in the order staff set (D-81): each switched-on section, drawn
 * by its type with its settings. A section with nothing to show (no
 * products, no quotes yet) simply is not there.
 */
export async function HomeSections() {
  const home = await getHome().catch(() => DEFAULT_HOME);
  // Product photos morph into the product page from the first shelf only.
  const morphId = home.sections.find((s) => s.type === "products")?.id;
  // Coco guides the page (D-107) unless staff switched him off on the hero.
  const hero = home.sections.find((s) => s.type === "hero");
  const guide =
    siteConfig.delight.mascot &&
    (!hero || read(hero.settings).bool("showMascot", true));
  return (
    <>
      {/* Without a hero the page still needs its one heading. */}
      {home.sections.some((s) => s.type === "hero") ? null : (
        <h1 className="sr-only">{t.brand}</h1>
      )}
      {home.sections.map((s, at) => (
        <Suspense
          key={s.id}
          fallback={
            s.type === "products" && at < 4 ? (
              <div className={GAP}>
                <ListSkeleton count={4} />
              </div>
            ) : null
          }
        >
          <Section s={s} at={at} home={home} morph={s.id === morphId} />
        </Suspense>
      ))}
      {guide ? <MascotGuide /> : null}
      {guide ? (
        // His greeting (D-117): personal, so request-time, with the store.
        <Suspense fallback={null}>
          <RuntimeOnly>
            <Greeting />
          </RuntimeOnly>
        </Suspense>
      ) : null}
    </>
  );
}
