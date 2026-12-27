import { defineConfig, devices } from '@playwright/test';
/** Browser E2E against a running staging/dev server (never production). Users are created by e2e/global-setup.ts, labelled e2e.*@arzen.invalid. */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 90_000,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'e2e/.results/report.json' }]],
  outputDir: 'e2e/.results/artifacts',
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', locale: 'ar-MA', timezoneId: 'Africa/Casablanca', screenshot: 'only-on-failure',
    launchOptions: process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {} },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /storefront|tombola/ },
  ],
});
