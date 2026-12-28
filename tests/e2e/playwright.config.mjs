// Browser check for the M14.1 tools (run by .github/workflows/browser-check.yml).
// Expects the production build in dist-web/ with the AI models staged into dist-web/models/.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs/,
  timeout: 300_000,
  expect: { timeout: 30_000 },
  workers: 2,
  retries: 0,
  reporter: [['list']],
  outputDir: '../../test-results',
  // PW_CHANNEL=chrome uses the Google Chrome installed on the machine instead of Playwright's own build.
  use: { baseURL: 'http://localhost:4173/', trace: 'off', channel: process.env.PW_CHANNEL || undefined },
  webServer: {
    command: 'npx vite preview --outDir dist-web --port 4173 --strictPort',
    cwd: '../..',
    url: 'http://localhost:4173/',
    reuseExistingServer: false,
    timeout: 60_000
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } }
  ]
});
