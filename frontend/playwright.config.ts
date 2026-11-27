import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "e2e-results.json" }]],
  use: {
    baseURL: "http://localhost:8080",
    trace: "off",
    screenshot: "only-on-failure"
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile", use: { ...devices["iPhone 13"] } }
  ],
  webServer: {
    command: "java -jar target/minhas-financas.jar",
    cwd: "..",
    url: "http://localhost:8080/api/v1/health",
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      APP_STORE: "memory",
      RATE_LIMIT_ANON_HOUR: "5000",
      RATE_LIMIT_ANON_DAY: "20000"
    }
  }
});
