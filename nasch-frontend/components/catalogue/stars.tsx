/** Read-only stars. The label carries the value; the glyphs are decoration. */
export function Stars({
  value,
  label,
  className = "",
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const full = Math.round(value);
  return (
    <span role="img" aria-label={label} className={`text-caramel ${className}`}>
      <span aria-hidden>{"★".repeat(full)}</span>
      <span aria-hidden className="text-biscuit">
        {"★".repeat(5 - full)}
      </span>
    </span>
  );
}
