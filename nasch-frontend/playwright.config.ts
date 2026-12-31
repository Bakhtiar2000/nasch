import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * Browser suite (M-99): the critical scenarios from the brief, driven through
 * the real storefront and console against the real API and a throwaway LOCAL
 * database (`nasch_ui`, recreated by `npm run ui:prepare` in nasch-backend:
 * reference data, a known owner and the development catalogue). Never Neon.
 *
 * Needs both apps built (`npx nest build` there, `npx next build` here) and the
 * local Docker services up (Postgres :5433, Mailpit :1026/:8026). The suite
 * starts its own servers and refuses a port already in use: a server you
 * started may be connected to Neon. Reuse yours only if it runs on `nasch_ui`,
 * with `UI_REUSE_SERVERS=1`. On other ports, build with the API there, since
 * the browser's `/backend` address is fixed at build time and checked below:
 * `API_ORIGIN=http://localhost:5100 npx next build`, then
 * `UI_WEB_PORT=3100 UI_API_PORT=5100 npm run test:ui`. Locally the installed Edge is used; CI installs
 * Chromium (`npx playwright install chromium`).
 *
 *   npm run test:ui
 */
const UI_DB = "postgresql://nasch:nasch@localhost:5433/nasch_ui";
const CI = !!process.env.CI;
// Console changes refresh the storefront cache at once (D-55); the review and
// price scenarios depend on it.
const REVALIDATE_SECRET = "ui-revalidate-secret-0123456789abcdef0123";
// Local MinIO, where the API stores uploads; the storefront's image optimizer
// only fetches from here (D-63). Build with the same value: `MEDIA_ORIGIN=…
// npx next build`.
const MEDIA_ORIGIN = "http://localhost:9100/nasch-public";
const WEB = `http://localhost:${process.env.UI_WEB_PORT ?? "3000"}`;
const API_PORT = process.env.UI_API_PORT ?? "5000";
const API = `http://localhost:${API_PORT}`;
// The specs read these too (e2e/access.spec.ts calls the API directly).
process.env.UI_WEB_ORIGIN = WEB;
process.env.UI_API_ORIGIN = API;

// 2026-12-29: a run reused servers already on :3000/:5000, and the browser's
// calls reached an API connected to Neon. Never reuse silently, and refuse a
// storefront build whose /backend rewrite goes to any API but the suite's.
const REUSE_SERVERS = !CI && process.env.UI_REUSE_SERVERS === "1";
assertBuildCallsSuiteApi();

function assertBuildCallsSuiteApi() {
  let manifest: { rewrites?: unknown };
  try {
    manifest = JSON.parse(
      readFileSync(
        join(process.cwd(), ".next", "routes-manifest.json"),
        "utf8",
      ),
    );
  } catch {
    return; // not built: `next start` fails on its own
  }
  const r = manifest.rewrites;
  const all = (
    Array.isArray(r) ? r : Object.values((r ?? {}) as object).flat()
  ) as { source?: string; destination?: string }[];
  const target = all.find((x) => x.source === "/backend/:path*")?.destination;
  if (!target || new URL(target).origin !== new URL(API).origin)
    throw new Error(
      `The storefront build sends /backend to ${target ?? "nowhere"}, not to the suite's API (${API}). ` +
        `Rebuild with API_ORIGIN=${API} npx next build. A browser test must never reach another API: it may be on Neon.`,
    );
}

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  // One shared database: specs run one at a time, each test makes its own data.
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: 0,
  timeout: 60_000,
  // A stuck run must end: CI would otherwise wait for its own job timeout.
  globalTimeout: 15 * 60_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: WEB,
    channel: CI ? undefined : "msedge",
    locale: "en-GB",
    timezoneId: "Asia/Dhaka",
    actionTimeout: 15_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      cwd: "../nasch-backend",
      command: "npm run ui:prepare && node dist/src/main.js",
      url: `${API}/health`,
      reuseExistingServer: REUSE_SERVERS,
      timeout: 180_000,
      env: {
        NODE_ENV: "test",
        PORT: API_PORT,
        DATABASE_URL: UI_DB,
        DIRECT_URL: UI_DB,
        UI_DATABASE_URL: UI_DB,
        // Rate limits would trip on one browser signing in over and over.
        THROTTLE_DISABLED: "true",
        REDIS_URL: "",
        SMTP_HOST: "localhost",
        SMTP_PORT: "1026",
        API_URL: API,
        FRONTEND_URL: WEB,
        ACCESS_SECRET: "ui-access-secret-0123456789abcdef012345",
        REFRESH_SECRET: "ui-refresh-secret-0123456789abcdef01234",
        LINK_SECRET: "ui-link-secret-0123456789abcdef0123456789",
        ANALYTICS_SECRET: "ui-analytics-secret-0123456789abcdef01234",
        SETTINGS_ENCRYPTION_KEY: "ui-settings-encryption-key-0123456789abcdef",
        BCRYPT_SALT_ROUNDS: "4",
        // Required at boot; nothing in the suite uploads (CI has no MinIO here).
        S3_ENDPOINT: "http://localhost:9100",
        S3_BUCKET: "nasch-public",
        S3_PRIVATE_BUCKET: "nasch-private",
        S3_ACCESS_KEY: "nasch-minio",
        S3_SECRET_KEY: "nasch-minio-secret",
        REVALIDATE_URL: `${WEB}/api/revalidate`,
        REVALIDATE_SECRET,
      },
    },
    {
      command: `npx next start -p ${new URL(WEB).port}`,
      url: WEB,
      reuseExistingServer: REUSE_SERVERS,
      timeout: 60_000,
      env: {
        API_ORIGIN: API,
        REVALIDATE_SECRET,
        MEDIA_ORIGIN,
      },
    },
  ],
});
