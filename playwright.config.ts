import { defineConfig, devices } from '@playwright/test'

const PORT = 4317
const isCi = Boolean(process.env.CI)

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: isCi ? 1 : undefined,
  forbidOnly: isCi,
  // A test that passes only sometimes is a problem of its own, so nothing is tried again.
  retries: 0,
  timeout: 30_000,
  reporter: [
    [isCi ? 'github' : 'list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // Requests of a service worker would pass by the network guard.
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'chromium',
      // The complete Chromium. The smaller one for tests lacks parts of the real browser.
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
  ],
  webServer: {
    // The same build that users get, in a folder of its own.
    command: `npx vite build --outDir dist-e2e --emptyOutDir --logLevel warn && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Never tests an older build that is still being served.
    reuseExistingServer: false,
    timeout: 120_000,
    // Made up, and takes precedence over a real one in .env or .env.local.
    env: { VITE_GOOGLE_CLIENT_ID: '000000000000-e2e.apps.googleusercontent.com' },
  },
})
