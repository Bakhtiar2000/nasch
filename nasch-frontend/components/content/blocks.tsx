import Image from "next/image";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import type { Block } from "@/lib/content/types";

/**
 * Renders content blocks (D-51). Everything is text in React elements, so
 * nothing in a block can become markup; paragraphs keep their line breaks.
 * Shared by the storefront and the console preview.
 */
export function ContentBlocks({
  blocks,
  locale,
}: {
  blocks: Block[];
  locale: Locale;
}) {
  return (
    <div className="space-y-5 text-base leading-relaxed">
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} locale={locale} />
      ))}
    </div>
  );
}

function BlockView({ block: b, locale }: { block: Block; locale: Locale }) {
  switch (b.type) {
    case "heading":
      return b.level === 3 ? (
        <h3 className="pt-2 text-xl font-semibold">{b.text}</h3>
      ) : (
        <h2 className="pt-4 font-display text-3xl font-semibold">{b.text}</h2>
      );
    case "paragraph":
      return <p className="whitespace-pre-line">{b.text}</p>;
    case "list": {
      const items = b.items.map((x, i) => <li key={i}>{x}</li>);
      return b.ordered ? (
        <ol className="list-decimal space-y-1 pl-6">{items}</ol>
      ) : (
        <ul className="list-disc space-y-1 pl-6">{items}</ul>
      );
    }
    case "quote":
      return (
        <figure className="border-l-4 border-biscuit pl-4">
          <blockquote className="font-display text-xl italic">
            {b.text}
          </blockquote>
          {b.cite ? (
            <figcaption className="mt-1 text-sm text-cocoa/70">
              — {b.cite}
            </figcaption>
          ) : null}
        </figure>
      );
    case "image":
      return (
        <figure>
          <Image
            src={b.url}
            alt={b.alt}
            width={1200}
            height={800}
            sizes="(min-width: 768px) 768px, 100vw"
            className="h-auto w-full rounded-lg"
          />
          {b.caption ? (
            <figcaption className="mt-2 text-sm text-cocoa/70">
              {b.caption}
            </figcaption>
          ) : null}
        </figure>
      );
    case "link":
      return b.href.startsWith("/") ? (
        <p>
          <Link
            href={localePath(locale, b.href)}
            className="font-medium text-burgundy underline-offset-4 hover:underline"
          >
            {b.label}
          </Link>
        </p>
      ) : (
        <p>
          <a
            href={b.href}
            rel="noopener noreferrer"
            target="_blank"
            className="font-medium text-burgundy underline-offset-4 hover:underline"
          >
            {b.label}
          </a>
        </p>
      );
    case "faq":
      return (
        <details className="rounded-lg border border-biscuit bg-ivory px-4 py-3">
          <summary className="cursor-pointer font-medium">{b.question}</summary>
          <p className="mt-2 whitespace-pre-line text-cocoa/90">{b.answer}</p>
        </details>
      );
  }
}
