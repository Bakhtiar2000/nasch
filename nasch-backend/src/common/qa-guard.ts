/**
 * Refuses to let a destructive QA script touch anything but a local database.
 *
 * `xecom-backend/.env` points `DATABASE_URL` at the Neon **development**
 * database, and `seed:qa` deletes every order, customer and product it finds
 * before writing its own. Forgetting to override the variable once would wipe
 * the shared database — so the check is a function that runs first, not a line
 * in a runbook somebody has to remember.
 *
 * Kept in `src/` rather than beside the script because Jest's `rootDir` is
 * `src` (the same reason `reference-data.ts` lives here), and a guard is
 * exactly the code that must be proven to refuse.
 *
 * `QA_ALLOW_DB_HOST` names one extra host for the rare case that genuinely
 * needs it. It is an exact match, never a pattern.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function assertLocalDatabase(
  databaseUrl: string | undefined,
  allowHost?: string,
): string {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set — refusing to guess a database.');
  }

  let host: string;
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    // Never echo the input: it carries a password.
    throw new Error('DATABASE_URL is not a valid URL.');
  }

  if (LOCAL_HOSTS.has(host)) return host;
  if (allowHost && host === allowHost) return host;

  throw new Error(
    `Refusing to run a destructive QA script against "${host}". ` +
      `QA seeds only run against localhost (see QA_RUNBOOK.md). ` +
      `Set DATABASE_URL to the local QA database, or QA_ALLOW_DB_HOST=${host} ` +
      `if you are certain.`,
  );
}
