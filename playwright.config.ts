import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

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
    ["json", { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_NAME || "playwright-results.json" }],
    // Hasil untuk TCMS. Nama file dari TCMS_RESULTS_FILE (Jenkins: results-<RUN_ID>.json); lokal: results.json.
    ["./src/tcms/reporter.ts"],
  ],

  use: {
    baseURL: process.env.BASE_URL || "https://lumina.dev.ops.satnusa.com",
    channel: process.env.BROWSER_CHANNEL || undefined,
    headless: isCI ? true : false, // agent Jenkins umumnya tanpa layar
    screenshot: "only-on-failure",
    video: "off",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    testIdAttribute: "id",
    ...(process.env.LOCAL ? {} : { launchOptions: { executablePath: "/usr/bin/chromium" } }),
    ignoreHTTPSErrors: true,
  },

  projects: [
    // 1) Login sekali, simpan sesi ke .auth/user.json
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
    },
    // 2) Semua test memakai sesi hasil login di atas
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: ".auth/user.json",
      },
      dependencies: ["setup"],
    },
  ],
});