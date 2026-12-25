import { defineConfig, devices } from '@playwright/test'

/**
 * Runs against the built site in `dist/client` (build first). With `E2E_SERVER=dev`, runs a short dev-server check
 * instead to catch React hydration mismatches only reported in dev.
 *
 * With `BASE_URL`, skips launching a server and tests an already-live site (`bun run e2e:live`).
 */
const isDev = process.env.E2E_SERVER === 'dev'
const port = isDev ? (process.env.DEV_PORT ?? '4190') : '4180'
const online = process.env.BASE_URL
const baseURL = online ? new URL(online).origin : `http://localhost:${port}`

/**
 * Mute audio and launch full headless Chromium rather than the stripped-down headless shell, whose touch pipeline
 * diverges on Linux. Chromium-only; other browsers stay silent until a test enables audio.
 */
const launchOptions = { args: ['--mute-audio'] }
const chromium = { ...devices['Desktop Chrome'], channel: 'chromium', launchOptions }

/**
 * Highest-variance cross-browser areas: scroll-driven rendering, focus, lost-connection errors, and Postgres in a
 * worker. Chromium runs all remaining specs as well.
 */
const everywhere = /\/(smoke|comfort|year|trouble|cheatsheet|styles|playground)\.spec\.ts/

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Cap workers since each spawns a browser with its own Postgres instance.
  workers: process.env.CI ? 2 : 4,
  // Tests that restart Postgres can hit up to 20s per boot (`FIRST_QUERY` in `e2e/fixtures.ts`), exceeding
  // Playwright's 30s default on slower CI runners.
  timeout: process.env.CI ? 60_000 : 30_000,
  // Write `playwright-report/` (each test with its final screenshot) only for build runs; skip during `E2E_SERVER=dev` so
  // the quick dev check doesn't overwrite the build report.
  reporter: [[process.env.CI ? 'github' : 'list'], ...(isDev ? [] : [['html', { open: 'never' }] as const])],
  use: {
    baseURL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    // Locally, keep every final screenshot for the HTML report. In CI, capture only failures so the artifact stays small.
    screenshot: process.env.CI ? 'only-on-failure' : 'on',
  },
  projects: isDev
    ? [{ name: 'dev', testMatch: 'dev.spec.ts', use: chromium }]
    : [
        { name: 'chromium', testIgnore: /\/(dev|phone)\.spec\.ts/, use: chromium },
        {
          name: 'chromium-phone',
          testMatch: 'phone.spec.ts',
          use: { ...devices['Pixel 7'], channel: 'chromium', launchOptions },
        },
        { name: 'firefox', testMatch: everywhere, use: devices['Desktop Firefox'] },
        { name: 'webkit', testMatch: everywhere, use: devices['Desktop Safari'] },
        // iOS Chrome and Firefox also run on WebKit.
        { name: 'webkit-phone', testMatch: /\/(smoke|phone)\.spec\.ts/, use: devices['iPhone 14'] },
      ],
  webServer: online
    ? undefined
    : {
        // In CI, an earlier step pre-records every example; `--same-content` prevents the dev server from re-running
        // them at startup since its cache is off there (see `scripts/record.ts`).
        command: isDev
          ? `node scripts/dev.ts --port ${port} --strictPort${process.env.CI ? ' --same-content' : ''}`
          : `./node_modules/.bin/wrangler dev --port ${port}`,
        url: baseURL,
        reuseExistingServer: true,
        // Cold dev-server startup records every example, which takes a while.
        timeout: 120_000,
      },
})
