import { cn } from "@/lib/utils";

/** A page's title block: optional eyebrow and breadcrumb, the h1, a line of text. */
export function PageHeader({
  eyebrow,
  title,
  text,
  before,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  text?: string | null;
  /** Above the heading (a breadcrumb). */
  before?: React.ReactNode;
  /** Below the text (a campaign notice). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("stagger mb-10 max-w-3xl", className)}>
      {before}
      {eyebrow ? (
        <p className="eyebrow mb-3 flex items-center gap-3 text-burgundy">
          <span aria-hidden className="h-px w-8 bg-caramel" />
          {eyebrow}
        </p>
      ) : null}
      <h1
        className="text-balance font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl"
        style={{ "--i": 0 } as React.CSSProperties}
      >
        {title}
      </h1>
      {text ? (
        <p
          className="mt-4 max-w-2xl text-lg leading-relaxed text-cocoa/80"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          {text}
        </p>
      ) : null}
      {children}
    </header>
  );
}
