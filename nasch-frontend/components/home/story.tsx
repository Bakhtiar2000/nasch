import Link from "next/link";
import {
  CakeSlice,
  Clock,
  Gift,
  HandHeart,
  Heart,
  Leaf,
  Plus,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { ProductImage } from "@/components/catalogue/product-image";
import { RichText } from "@/components/rich-text/rich-text";
import { Button } from "@/components/ui/button";
import { linkOf, read, type Settings } from "@/lib/content/home";
import { t } from "@/lib/messages";
import type { RichDoc } from "@/lib/rich-text";
import { jsonLdScript } from "@/lib/seo";
import { cn } from "@/lib/utils";
import {
  backgroundOf,
  Band,
  GAP,
  Heading,
  Paragraphs,
  Picture,
  Placeholder,
  TextLink,
  TONE,
  TONES,
} from "./parts";

/** The homepage's own-words sections (D-81): staff write them, add pictures, choose colours. */

const hid = (id: string) => `home-${id}`;

/** A strip of short phrases under the hero, drifting or still. */
export function Ribbon({
  settings,
  afterHero,
}: {
  settings: Settings;
  afterHero: boolean;
}) {
  const r = read(settings);
  const words = r
    .list("items")
    .map((x) => read(x).text("text"))
    .filter((x): x is string => !!x);
  const items = words.length ? words : [t.tagline];
  const tone = r.pick("tone", ["none", "cocoa", "burgundy"] as const, "none");
  const band =
    tone === "cocoa"
      ? "bg-cocoa text-ivory"
      : tone === "burgundy"
        ? "bg-burgundy text-ivory"
        : "text-caramel";
  const space = afterHero ? (tone === "none" ? "-mt-4 sm:-mt-6" : "") : GAP;
  if (r.pick("style", ["marquee", "static"] as const, "marquee") === "static")
    return (
      <div className={cn("full-bleed", band, space)}>
        <ul className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-4 py-5 sm:px-6">
          {items.map((w, k) => (
            <li key={k} className="eyebrow flex items-center gap-8">
              {k ? (
                <span aria-hidden className="opacity-50">
                  ·
                </span>
              ) : null}
              {w}
            </li>
          ))}
        </ul>
      </div>
    );
  // Enough copies to fill a wide screen; the second half makes the loop seamless.
  const run = Array.from(
    { length: Math.max(2, Math.ceil(8 / items.length)) },
    () => items,
  ).flat();
  return (
    <div className={cn("full-bleed overflow-hidden", band, space)}>
      <p className="sr-only">{items.join(" · ")}</p>
      <div
        aria-hidden
        className={cn(
          "marquee flex w-max gap-10 whitespace-nowrap py-6 font-display text-2xl italic sm:text-3xl",
          tone !== "none" && "py-5 text-xl sm:text-2xl",
        )}
      >
        {[...run, ...run].map((w, k) => (
          <span key={k} className="flex items-center gap-10">
            {w}
            <span
              className={cn(
                "text-base not-italic",
                tone === "none" ? "text-biscuit" : "text-gold",
              )}
            >
              ✦
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** A picture beside words on a colour: a season's special, a gift idea. */
export function Split({ id, settings }: { id: string; settings: Settings }) {
  const r = read(settings);
  const title = r.text("title");
  if (!title) return null;
  const tone = r.pick("tone", TONES, "cream");
  const look = TONE[tone];
  const text = r.text("text");
  const link = linkOf(r);
  const link2 = linkOf(r, "2");
  return (
    <section
      aria-labelledby={hid(id)}
      className={cn("full-bleed grid lg:grid-cols-2", GAP, look.band)}
    >
      <div
        className={cn(
          "relative min-h-80 sm:min-h-[28rem] lg:min-h-[38rem]",
          r.pick("imageSide", ["left", "right"] as const, "left") === "right" &&
            "lg:order-2",
        )}
      >
        <Picture
          src={r.text("image")}
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="absolute inset-0 h-full w-full"
        />
      </div>
      <div className="flex items-center px-6 py-16 sm:px-12 lg:px-16 xl:px-24">
        <div className="reveal max-w-lg">
          {r.text("eyebrow") ? (
            <p className={cn("eyebrow mb-5", look.eyebrow)}>
              {r.text("eyebrow")}
            </p>
          ) : null}
          <h2
            id={hid(id)}
            className="text-balance font-display text-4xl font-normal leading-[1.08] tracking-tight sm:text-5xl"
          >
            {title}
            {r.text("accent") ? (
              <span className="block italic">{r.text("accent")}</span>
            ) : null}
          </h2>
          {text ? (
            <Paragraphs text={text} className={cn("mt-6", look.muted)} />
          ) : null}
          {link || link2 ? (
            <div className="mt-9 flex flex-col items-start gap-6">
              {link ? (
                <Button
                  asChild
                  size="lg"
                  variant={look.dark ? "light" : "primary"}
                  className="rounded-none text-xs font-semibold uppercase tracking-[0.18em]"
                >
                  <Link href={link.href}>{link.label}</Link>
                </Button>
              ) : null}
              {link2 ? (
                <TextLink href={link2.href}>{link2.label}</TextLink>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** A centred story, with up to three highlights. */
export function Story({ id, settings }: { id: string; settings: Settings }) {
  const r = read(settings);
  const title = r.text("title");
  if (!title) return null;
  const look = TONE[r.pick("tone", TONES, "cream")];
  const text = r.text("text");
  const link = linkOf(r);
  const stats = r
    .list("stats")
    .map(read)
    .flatMap((s) => {
      const value = s.text("value");
      const label = s.text("label");
      return value && label ? [{ value, label, text: s.text("text") }] : [];
    });
  return (
    <Band tone={r.pick("tone", TONES, "cream")} labelledBy={hid(id)}>
      <div className="reveal mx-auto max-w-3xl text-center">
        <Heading
          id={hid(id)}
          eyebrow={r.text("eyebrow")}
          eyebrowClass={look.eyebrow}
          title={title}
          accent={r.text("accent")}
          center
        />
        {stats.length ? (
          <dl
            className={cn(
              "mx-auto mt-12 grid gap-10",
              stats.length > 1 && "sm:grid-cols-2",
              stats.length > 2 && "lg:grid-cols-3",
            )}
          >
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col-reverse items-center">
                {s.text ? (
                  <dd
                    className={cn(
                      "order-first mt-2 max-w-xs text-sm",
                      look.muted,
                    )}
                  >
                    {s.text}
                  </dd>
                ) : null}
                <dt className="mt-1 text-sm font-medium uppercase tracking-[0.16em]">
                  {s.label}
                </dt>
                <dd
                  className={cn(
                    "font-display text-5xl",
                    look.dark ? "text-gold" : "text-burgundy",
                  )}
                >
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {text ? (
          <Paragraphs
            text={text}
            className={cn("mx-auto mt-10 max-w-2xl text-lg", look.muted)}
          />
        ) : null}
        {link ? (
          <TextLink href={link.href} className="mt-10">
            {link.label}
          </TextLink>
        ) : null}
      </div>
    </Band>
  );
}

export interface Tile {
  key: string;
  image: string | null;
  eyebrow: string | null;
  title: string;
  text?: string | null;
  link: { label: string; href: string } | null;
}

const SHAPE = {
  tall: "aspect-[4/5]",
  square: "aspect-square",
  wide: "aspect-[16/10]",
};

/** Large pictures with words laid over them; the whole tile is the link. */
export function Tiles({
  id,
  eyebrow,
  title,
  action,
  shape,
  tiles,
}: {
  id: string;
  eyebrow: string | null;
  title: string | null;
  action?: React.ReactNode;
  shape: keyof typeof SHAPE;
  tiles: Tile[];
}) {
  if (!tiles.length) return null;
  const n = tiles.length;
  return (
    <section
      {...(title
        ? { "aria-labelledby": hid(id) }
        : { "aria-label": eyebrow ?? t.home.tiles })}
      className={GAP}
    >
      {title ? (
        <Heading
          id={hid(id)}
          eyebrow={eyebrow}
          title={title}
          action={action}
          className="reveal mb-10"
        />
      ) : null}
      <ul
        className={cn(
          "grid gap-4 sm:gap-6",
          n > 1 && "sm:grid-cols-2",
          n === 3 && "lg:grid-cols-3",
          n === 4 && "lg:grid-cols-4",
        )}
      >
        {tiles.map((tile) => (
          <li
            key={tile.key}
            data-guide-card
            className="group reveal relative isolate overflow-hidden bg-cocoa text-ivory"
          >
            {tile.image ? (
              <ProductImage
                src={tile.image}
                alt=""
                sizes={
                  n > 2
                    ? "(min-width: 1024px) 33vw, 50vw"
                    : "(min-width: 640px) 50vw, 100vw"
                }
                className={cn(
                  SHAPE[shape],
                  "transition-transform duration-1000 ease-soft group-hover:scale-[1.04]",
                )}
              />
            ) : (
              <Placeholder className={SHAPE[shape]} />
            )}
            <div
              aria-hidden
              className="absolute inset-0 bg-linear-to-t from-cocoa/85 via-cocoa/25 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              {tile.eyebrow ? (
                <p className="eyebrow mb-3 text-ivory/90">{tile.eyebrow}</p>
              ) : null}
              <h3 className="text-balance font-display text-3xl font-normal leading-tight sm:text-4xl">
                {tile.title}
              </h3>
              {tile.text ? (
                <p className="mt-2 max-w-md text-ivory/85">{tile.text}</p>
              ) : null}
              {tile.link ? (
                <TextLink
                  href={tile.link.href}
                  className="mt-5 after:absolute after:inset-0 after:content-['']"
                >
                  {tile.link.label}
                </TextLink>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TilesSection({
  id,
  settings,
}: {
  id: string;
  settings: Settings;
}) {
  const r = read(settings);
  const link = linkOf(r);
  const tiles = r.list("tiles").flatMap((x, k): Tile[] => {
    const s = read(x);
    const title = s.text("title");
    return title
      ? [
          {
            key: `${k}`,
            image: s.text("image"),
            eyebrow: s.text("eyebrow"),
            title,
            link: linkOf(s),
          },
        ]
      : [];
  });
  return (
    <Tiles
      id={id}
      eyebrow={r.text("eyebrow")}
      title={r.text("title")}
      action={link ? <TextLink href={link.href}>{link.label}</TextLink> : null}
      shape={r.pick("shape", ["tall", "square", "wide"] as const, "tall")}
      tiles={tiles}
    />
  );
}

const BANNER_HEIGHT = {
  tall: "min-h-[34rem]",
  medium: "min-h-[26rem]",
  short: "min-h-[18rem]",
};

/** One picture across the page with words over it. */
export function ImageBanner({
  id,
  settings,
}: {
  id: string;
  settings: Settings;
}) {
  const r = read(settings);
  const title = r.text("title");
  if (!title) return null;
  const image = r.text("image");
  const center =
    r.pick("align", ["left", "center"] as const, "left") === "center";
  const text = r.text("text");
  const link = linkOf(r);
  return (
    <section
      aria-labelledby={hid(id)}
      className={cn(
        "full-bleed relative isolate overflow-hidden bg-cocoa text-ivory",
        GAP,
      )}
    >
      {image ? (
        r.bool("fixed", false) ? (
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-cover bg-center md:bg-fixed"
            style={{ backgroundImage: backgroundOf(image) }}
          />
        ) : (
          <ProductImage
            src={image}
            alt=""
            sizes="100vw"
            className="absolute inset-0 -z-10 aspect-auto h-full w-full"
          />
        )
      ) : (
        <Placeholder className="absolute inset-0 -z-10" glyph={false} />
      )}
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 -z-10",
          center
            ? "bg-cocoa/55"
            : "bg-linear-to-r from-cocoa/85 via-cocoa/50 to-transparent",
        )}
      />
      <div
        className={cn(
          "mx-auto flex max-w-7xl flex-col justify-center px-4 py-16 sm:px-6 lg:px-8",
          BANNER_HEIGHT[
            r.pick("height", ["tall", "medium", "short"] as const, "medium")
          ],
          center && "items-center text-center",
        )}
      >
        <div className="reveal max-w-2xl">
          <Heading
            id={hid(id)}
            eyebrow={r.text("eyebrow")}
            eyebrowClass="text-gold"
            title={title}
            center={center}
          />
          {text ? (
            <Paragraphs text={text} className="mt-6 text-lg text-ivory/85" />
          ) : null}
          {link ? (
            <TextLink href={link.href} className="mt-9">
              {link.label}
            </TextLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const ICONS = {
  gift: Gift,
  heart: Heart,
  leaf: Leaf,
  sparkles: Sparkles,
  star: Star,
  truck: Truck,
  shield: ShieldCheck,
  clock: Clock,
  hand: HandHeart,
  cake: CakeSlice,
};
const ICON_KEYS = Object.keys(ICONS) as (keyof typeof ICONS)[];

export function Features({ id, settings }: { id: string; settings: Settings }) {
  const r = read(settings);
  const items = r.list("items").flatMap((x) => {
    const s = read(x);
    const title = s.text("title");
    return title
      ? [
          {
            title,
            text: s.text("text"),
            icon: ICONS[s.pick("icon", ICON_KEYS, "gift")],
          },
        ]
      : [];
  });
  if (!items.length) return null;
  const tone = r.pick("tone", TONES, "ivory");
  const look = TONE[tone];
  const title = r.text("title");
  return (
    <Band tone={tone} labelledBy={hid(id)}>
      {title ? (
        <Heading
          id={hid(id)}
          eyebrow={r.text("eyebrow")}
          eyebrowClass={look.eyebrow}
          title={title}
          center
          className="reveal mb-14"
        />
      ) : (
        <h2 id={hid(id)} className="sr-only">
          {r.text("eyebrow") ?? t.home.features}
        </h2>
      )}
      <ul
        className={cn(
          "grid gap-12 text-center",
          items.length > 1 && "sm:grid-cols-2",
          items.length > 2 && "lg:grid-cols-4",
          items.length === 3 && "lg:grid-cols-3",
        )}
      >
        {items.map(({ title: h, text, icon: Icon }) => (
          <li key={h} className="reveal flex flex-col items-center">
            <span
              className={cn(
                "inline-flex size-14 items-center justify-center rounded-full border",
                look.dark
                  ? "border-gold/50 text-gold"
                  : "border-caramel/50 text-burgundy",
              )}
            >
              <Icon aria-hidden className="size-6" strokeWidth={1.5} />
            </span>
            <h3 className="mt-5 font-display text-2xl">{h}</h3>
            {text ? (
              <p className={cn("mt-2 max-w-xs", look.muted)}>{text}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </Band>
  );
}

export function Testimonials({
  id,
  settings,
}: {
  id: string;
  settings: Settings;
}) {
  const r = read(settings);
  const items = r.list("items").flatMap((x) => {
    const s = read(x);
    const quote = s.text("quote");
    const name = s.text("name");
    return quote && name ? [{ quote, name, detail: s.text("detail") }] : [];
  });
  if (!items.length) return null;
  return (
    <section aria-labelledby={hid(id)} className={GAP}>
      <Heading
        id={hid(id)}
        eyebrow={r.text("eyebrow") ?? t.home.kindWordsEyebrow}
        title={r.text("title") ?? t.home.kindWords}
        center
        className="reveal mb-12"
      />
      <ul
        className={cn(
          "grid gap-6",
          items.length > 1 && "md:grid-cols-2",
          items.length > 2 && "lg:grid-cols-3",
        )}
      >
        {items.map((q, k) => (
          <li key={k} data-guide-card className="reveal">
            <figure className="flex h-full flex-col border border-biscuit/60 bg-ivory p-8">
              <Quote
                aria-hidden
                className="size-8 text-caramel"
                strokeWidth={1.25}
              />
              <blockquote className="mt-4 flex-1 font-display text-xl italic leading-relaxed">
                {q.quote}
              </blockquote>
              <figcaption className="mt-6 text-sm">
                <span className="font-semibold uppercase tracking-[0.16em]">
                  {q.name}
                </span>
                {q.detail ? (
                  <span className="block text-cocoa/70">{q.detail}</span>
                ) : null}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Faq({ id, settings }: { id: string; settings: Settings }) {
  const r = read(settings);
  const items = r.list("items").flatMap((x) => {
    const s = read(x);
    const question = s.text("question");
    const answer = s.text("answer");
    return question && answer ? [{ question, answer }] : [];
  });
  if (!items.length) return null;
  return (
    <section aria-labelledby={hid(id)} className={cn("mx-auto max-w-3xl", GAP)}>
      <Heading
        id={hid(id)}
        eyebrow={r.text("eyebrow")}
        title={r.text("title") ?? t.home.faq}
        center
        className="reveal mb-10"
      />
      <div className="divide-y divide-biscuit border-y border-biscuit">
        {items.map((q, k) => (
          <details key={k} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-left font-display text-xl [&::-webkit-details-marker]:hidden">
              {q.question}
              <Plus
                aria-hidden
                className="size-5 shrink-0 text-burgundy transition-transform duration-300 group-open:rotate-45"
              />
            </summary>
            <Paragraphs text={q.answer} className="pb-6 text-cocoa/80" />
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: items.map((q) => ({
              "@type": "Question",
              name: q.question,
              acceptedAnswer: { "@type": "Answer", text: q.answer },
            })),
          }),
        }}
      />
    </section>
  );
}

export function TextBlock({
  id,
  settings,
}: {
  id: string;
  settings: Settings;
}) {
  const r = read(settings);
  const body = r.raw("body");
  const doc = Array.isArray(body) ? (body as RichDoc) : [];
  const title = r.text("title");
  if (!doc.length && !title) return null;
  const center =
    r.pick("align", ["center", "left"] as const, "center") === "center";
  const link = linkOf(r);
  return (
    <section
      {...(title
        ? { "aria-labelledby": hid(id) }
        : { "aria-label": r.text("eyebrow") ?? t.brand })}
      className={cn("reveal mx-auto max-w-3xl", GAP, center && "text-center")}
    >
      {title ? (
        <Heading
          id={hid(id)}
          eyebrow={r.text("eyebrow")}
          title={title}
          center={center}
          className="mb-8"
        />
      ) : null}
      {doc.length ? <RichText doc={doc} /> : null}
      {link ? (
        <TextLink href={link.href} className="mt-8">
          {link.label}
        </TextLink>
      ) : null}
    </section>
  );
}

export function Gallery({ id, settings }: { id: string; settings: Settings }) {
  const r = read(settings);
  const images = r.list("images").flatMap((x) => {
    const s = read(x);
    const image = s.text("image");
    return image
      ? [{ image, alt: s.text("alt") ?? "", href: s.text("linkHref") }]
      : [];
  });
  if (!images.length) return null;
  const link = linkOf(r);
  const title = r.text("title");
  return (
    <section
      {...(title
        ? { "aria-labelledby": hid(id) }
        : { "aria-label": t.home.gallery })}
      className={GAP}
    >
      {title ? (
        <Heading
          id={hid(id)}
          eyebrow={r.text("eyebrow")}
          title={title}
          action={
            link ? <TextLink href={link.href}>{link.label}</TextLink> : null
          }
          className="reveal mb-10"
        />
      ) : null}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {images.map((g, k) => {
          const pic = (
            <ProductImage
              src={g.image}
              alt={g.alt}
              sizes="(min-width: 640px) 25vw, 50vw"
              className="transition-transform duration-700 ease-soft group-hover:scale-[1.05]"
            />
          );
          return (
            <li key={k} className="group reveal overflow-hidden">
              {g.href ? (
                g.href.startsWith("/") ? (
                  <Link href={g.href} className="block">
                    {pic}
                  </Link>
                ) : (
                  <a href={g.href} rel="noopener" className="block">
                    {pic}
                  </a>
                )
              ) : (
                pic
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
