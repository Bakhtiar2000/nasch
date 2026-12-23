import { defineConfig } from "@playwright/test";
import browserSuite from "./playwright.config";

/**
 * Lab Core Web Vitals (M-99): same servers and fresh `nasch_ui` database as
 * the browser suite, kept out of it because timings belong in their own run.
 * The `photos` project gives the catalogue real-sized photos first.
 *
 *   npm run test:vitals
 */
export default defineConfig({
  ...browserSuite,
  testDir: "vitals",
  timeout: 10 * 60_000,
  globalTimeout: 45 * 60_000,
  reporter: "list",
  projects: [
    { name: "photos", testMatch: /photos\.setup\.ts/ },
    {
      name: "vitals",
      testMatch: /\.vitals\.ts$/,
      dependencies: ["photos"],
    },
  ],
});
