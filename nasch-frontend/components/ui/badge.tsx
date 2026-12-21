import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-biscuit/50 text-cocoa",
  good: "bg-sage/30 text-cocoa",
  warn: "bg-caramel/25 text-cocoa",
  bad: "bg-burgundy text-ivory",
} as const;

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof tones;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
