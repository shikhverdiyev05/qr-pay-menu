import { defineConfig, devices } from '@playwright/test';
import { API_URL, BASE_URL, WEB_PORT, apiEnv, webEnv } from './settings';

const ci = !!process.env.CI;

export default defineConfig({
  testDir: 'tests',
  // The tests share one database and its demo data.
  workers: 1,
  fullyParallel: false,
  forbidOnly: ci,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    // Locally the installed Chrome, in CI the browser Playwright downloads.
    ...(ci ? {} : { channel: 'chrome' }),
    locale: 'az-AZ',
    timezoneId: 'Asia/Baku',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node scripts/start-api.mjs',
      url: `${API_URL}/readyz`,
      env: { ...process.env, ...apiEnv },
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      command: `pnpm --filter @qrpay/web exec next start -p ${WEB_PORT}`,
      url: `${BASE_URL}/legal/about`,
      env: { ...process.env, ...webEnv },
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
