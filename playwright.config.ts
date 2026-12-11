import { defineConfig, devices } from '@playwright/test';

// End-to-end tests: the real app in a real browser, used the way a person uses it (clicks,
// typing, dragging). They run on every push in GitHub Actions, next to the unit tests.
//   npm run e2e            all of them
//   npm run e2e -- grid    only e2e/grid.spec.ts
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:5199/',
    // In CI, a failing test leaves its trace and a video (uploaded with the results), to see the bug.
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    video: process.env.CI ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
    viewport: { width: 1500, height: 900 },
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1500, height: 900 } }, testIgnore: /mobile/ },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
    // Reference pictures (e2e/views.visual.ts): only when asked for, with npm run e2e:vistas.
    ...(process.env.VISTAS ? [{ name: 'vistas', use: { ...devices['Desktop Chrome'], viewport: { width: 1500, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR' }, testMatch: /\.visual\.ts$/ }] : []),
  ],
  snapshotPathTemplate: '{testDir}/__vistas__/{arg}{ext}',
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
