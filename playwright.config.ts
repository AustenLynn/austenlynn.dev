import { defineConfig, devices } from '@playwright/test';

// End-to-end checks run against the production build, served by
// scripts/serve.mjs. Set BASE_URL to point them at a deployed site instead.
const external = process.env.BASE_URL;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: external ?? 'http://localhost:4322',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    // Other engines are opt-in: CROSS_BROWSER=1 npm run test:e2e
    ...(process.env.CROSS_BROWSER
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'safari', use: { ...devices['Desktop Safari'] } },
          { name: 'iphone', use: { ...devices['iPhone 13'] } },
        ]
      : []),
  ],
  webServer: external
    ? undefined
    : {
        command: 'node scripts/serve.mjs 4322',
        url: 'http://localhost:4322',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
