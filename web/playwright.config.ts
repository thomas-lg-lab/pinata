import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // One project per file: projects never share a worker, so each file gets a PocketBase of its own (e2e/fixtures.ts).
  projects: ['guest', 'backstage', 'a11y', 'sso'].map((name) => ({ name, testMatch: `${name}.e2e.ts` })),
  forbidOnly: !!process.env.CI,
  workers: 3,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    // The Chrome already on the machine and on GitHub's runners: no browser to download.
    channel: process.env.E2E_CHANNEL || 'chrome',
    locale: 'en-US',
    timezoneId: 'Europe/Paris',
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
})
