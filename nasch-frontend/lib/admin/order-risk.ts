/**
 * The order risk score as the console shows it (M-58, D-91). The API scores
 * cash-on-delivery orders 0–100 and holds those at or above the owner's
 * threshold; these are only the labels. Levels match `order-risk.ts`.
 */
export interface RiskReason {
  points: number;
  text: string;
}

export const RISK_FILTERS = [
  { value: "", label: "Any risk" },
  { value: "MEDIUM", label: "Risk 20 and up" },
  { value: "HIGH", label: "High risk (50 and up)" },
] as const;

/** A badge for a score worth a look, or null (low, or not scored). */
export function riskBadge(
  score: number | null | undefined,
): { label: string; tone: "warn" | "bad" } | null {
  if (score == null || score < 20) return null;
  return score >= 50
    ? { label: `High risk ${score}`, tone: "bad" }
    : { label: `Risk ${score}`, tone: "warn" };
}

/** "+35" / "−30", for the reasons list. */
export const points = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
