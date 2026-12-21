export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-md rounded-xl border border-biscuit bg-ivory p-6 shadow-sm sm:p-8">
      <h1 className="mb-6 font-display text-3xl font-semibold text-cocoa">
        {title}
      </h1>
      {children}
    </main>
  );
}
