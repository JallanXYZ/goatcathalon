// Playwright config for the static GOATcathalon site.
// The site root is the parent directory; it is served by http-server on port 8080.
const { defineConfig } = require('@playwright/test');

const PORT = Number(process.env.PORT || 8080);

module.exports = defineConfig({
  testDir: './specs',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'checks', testIgnore: /screens\.spec\.js/ },
    { name: 'screens', testMatch: /screens\.spec\.js/ },
  ],
  webServer: {
    command: `npx http-server .. -p ${PORT} -s -c-1`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
