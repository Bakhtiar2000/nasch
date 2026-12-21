import { connection } from "next/server";

/**
 * Marks its subtree as request-time: it runs when someone asks, never during
 * `next build`. Used for catalogue data, so the build does not need the API
 * to be running (reads are still cached by `use cache` at runtime).
 * Always wrap in <Suspense>.
 */
export async function RuntimeOnly({ children }: { children: React.ReactNode }) {
  await connection();
  return children;
}
