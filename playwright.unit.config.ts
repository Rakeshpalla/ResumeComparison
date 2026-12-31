import { defineConfig } from "@playwright/test";

/** Fast tests with no browser, database or real AI calls. Run with: npm test */
export default defineConfig({
  testDir: "tests/unit",
  timeout: 30_000,
  fullyParallel: true,
  reporter: "list"
});
