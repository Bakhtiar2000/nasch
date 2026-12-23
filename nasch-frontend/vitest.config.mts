import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": import.meta.dirname } },
  // Pure logic tests: no DOM. A file that needs one opts in with
  // `// @vitest-environment jsdom` (jsdom start-up raced cold runs on Windows).
  test: {
    environment: "node",
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", ".next/**"],
  },
});
