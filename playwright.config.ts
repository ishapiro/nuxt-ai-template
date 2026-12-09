import { defineConfig, devices } from '@playwright/test'
import { BASE_URL } from './tests/helpers/test-env'

// Browser tests against the test server (`npm run test:serve`, localhost:8788). One worker: the
// suite shares one server and one D1 database, and specs seed through it.
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  // One retry: a test that passes on retry is still reported "flaky", never silently green, and
  // the retry is what records the trace and video below.
  retries: 1,
  // A dead server otherwise turns into a failure per test; stop early instead.
  maxFailures: 25,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  // The json file is the durable record of the last run — Playwright wipes test-results/ and the
  // html report at the start of every run.
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'tests/.last-run/results.json' }],
  ],
  use: {
    baseURL: BASE_URL,
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    video: 'on-first-retry',
    // Selectors use data-test="…" (page.getByTestId).
    testIdAttribute: 'data-test',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, grepInvert: /@mobile-only/ },
    // Only specs tagged @mobile also run at a phone viewport; behaviour that doesn't depend on
    // width shouldn't double the suite.
    { name: 'mobile', use: { ...devices['Pixel 5'] }, grep: /@mobile/ },
  ],
  globalSetup: './tests/scripts/playwright-global-setup.ts',
  globalTeardown: './tests/scripts/playwright-global-teardown.ts',
})
