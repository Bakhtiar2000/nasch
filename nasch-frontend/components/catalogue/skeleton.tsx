/** Placeholder cards while a listing loads: a slow sheen, the cards' own shape. */
export function ListSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      aria-hidden
      className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3">
          <div className="shimmer aspect-square rounded-3xl" />
          <div className="shimmer h-5 w-3/4 rounded-full" />
          <div className="shimmer h-4 w-1/3 rounded-full" />
        </div>
      ))}
    </div>
  );
}
