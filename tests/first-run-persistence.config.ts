import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "first-run-persistence.spec.ts",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["line"]],
  use: { trace: "retain-on-failure" },
});
