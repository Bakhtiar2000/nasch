import { Fragment } from "react";
import Link from "next/link";
import { COLOR_HEX, type RichDoc, type RichSpan } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/**
 * Renders a rich-text document (D-76). Every run of text is a React text
 * node inside elements chosen here, so nothing stored can become markup.
 * Shared by the storefront, the pop-up and the console preview.
 */
export function RichText({
  doc,
  className,
  size = "md",
}: {
  doc: RichDoc;
  className?: string;
  /** "sm" for the pop-up and other small boxes. */
  size?: "sm" | "md";
}) {
  return (
    <div
      className={cn(
        "rich-text",
        size === "sm" ? "space-y-3 text-[0.95rem]" : "space-y-5 text-base",
        "leading-relaxed",
        className,
      )}
    >
      {doc.map((n, i) => {
        const style =
          "align" in n && n.align ? { textAlign: n.align } : undefined;
        switch (n.type) {
          case "paragraph":
            return n.spans.length ? (
              <p key={i} style={style}>
                <Spans spans={n.spans} />
              </p>
            ) : (
              <div key={i} aria-hidden className="h-3" />
            );
          case "heading":
            return n.level === 3 ? (
              <h3 key={i} style={style} className="pt-2 text-xl font-semibold">
                <Spans spans={n.spans} />
              </h3>
            ) : (
              <h2
                key={i}
                style={style}
                className={cn(
                  "pt-3 font-display font-semibold",
                  size === "sm" ? "text-2xl" : "text-3xl",
                )}
              >
                <Spans spans={n.spans} />
              </h2>
            );
          case "list": {
            const items = n.items.map((it, j) => (
              <li key={j}>
                <Spans spans={it} />
              </li>
            ));
            return n.ordered ? (
              <ol
                key={i}
                className="list-decimal space-y-1 pl-6 marker:text-caramel"
              >
                {items}
              </ol>
            ) : (
              <ul
                key={i}
                className="list-disc space-y-1 pl-6 marker:text-caramel"
              >
                {items}
              </ul>
            );
          }
          case "quote":
            return (
              <blockquote
                key={i}
                className="border-l-4 border-caramel/60 pl-4 font-display text-xl italic"
              >
                <Spans spans={n.spans} />
              </blockquote>
            );
          case "rule":
            return (
              <hr
                key={i}
                className="mx-auto w-24 border-0 border-t-2 border-dotted border-caramel/60"
              />
            );
        }
      })}
    </div>
  );
}

function Spans({ spans }: { spans: RichSpan[] }) {
  return spans.map((s, i) => <Span key={i} span={s} />);
}

function Span({ span: s }: { span: RichSpan }) {
  const marks = new Set(s.marks);
  const lines = s.text.split("\n");
  let out: React.ReactNode = lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 ? <br /> : null}
      {line}
    </Fragment>
  ));
  if (marks.has("strike")) out = <s>{out}</s>;
  if (marks.has("underline")) out = <u className="underline-offset-4">{out}</u>;
  if (marks.has("italic")) out = <em>{out}</em>;
  if (marks.has("bold")) out = <strong className="font-semibold">{out}</strong>;
  if (s.color) out = <span style={{ color: COLOR_HEX[s.color] }}>{out}</span>;
  if (s.href) {
    const cls =
      "link-draw font-medium text-burgundy decoration-caramel underline-offset-4";
    out = s.href.startsWith("/") ? (
      <Link href={s.href} className={cls}>
        {out}
      </Link>
    ) : (
      <a
        href={s.href}
        target="_blank"
        rel="noopener noreferrer"
        className={cls}
      >
        {out}
      </a>
    );
  }
  return out;
}
