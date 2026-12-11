import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";
import { DEFAULT_USER, authFile } from "./src/core/Users";

const isCI = !!process.env.CI; // Jenkinsfile mengisi CI=true

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0, // TCMS: retry membuat data dummy yang sama dua kali (FSD 8.9)
  workers: isCI ? 2 : undefined,

  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["allure-playwright", { resultsDir: "allure-results" }],
    // JSON bawaan Playwright (debug). Nama file dari Jenkins; lokal: playwright-results.json.
    // Jangan "results.json": nama itu dipakai reporter TCMS di bawah.
    [
      "json",
      {
        outputFile:
          process.env.PLAYWRIGHT_JSON_OUTPUT_NAME || "playwright-results.json",
      },
    ],
    // Hasil untuk TCMS. Nama file dari TCMS_RESULTS_FILE (Jenkins: results-<RUN_ID>.json); lokal: results.json.
    ["./src/tcms/reporter.ts"],
  ],

  use: {
    baseURL: process.env.BASE_URL || "https://lumina.dev.ops.satnusa.com",
    channel: process.env.BROWSER_CHANNEL || undefined,
    headless: true, // agent Jenkins umumnya tanpa layar
    screenshot: "only-on-failure",
    video: "off",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    testIdAttribute: "id",
    ...(process.env.LOCAL
      ? {}
      : { launchOptions: { executablePath: "/usr/bin/chromium" } }),
    ignoreHTTPSErrors: true,
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      timeout: 120_000,
      retries: 0,
    },
    {
      name: "chromium",
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
      use: {
        storageState: authFile(DEFAULT_USER),
        ...devices["Desktop Chrome"],
      },
    },
  ],
});
