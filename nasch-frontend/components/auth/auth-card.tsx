export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-md rounded-3xl border border-biscuit/60 bg-ivory p-6 shadow-soft sm:p-10">
      <h1 className="mb-6 font-display text-3xl font-semibold text-cocoa">
        {title}
      </h1>
      {children}
    </main>
  );
}
