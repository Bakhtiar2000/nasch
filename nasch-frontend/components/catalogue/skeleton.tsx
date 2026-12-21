export function ListSkeleton() {
  return (
    <div
      aria-hidden
      className="grid animate-pulse grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="aspect-square rounded-lg bg-biscuit/40" />
          <div className="h-4 w-3/4 rounded bg-biscuit/40" />
          <div className="h-4 w-1/3 rounded bg-biscuit/40" />
        </div>
      ))}
    </div>
  );
}
