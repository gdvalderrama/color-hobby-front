// Browser tests in e2e/. They run the page in Chromium with the color API
// stubbed, so they never reach the real API. `npm run test:e2e` runs them.
const { defineConfig, devices } = require('@playwright/test');

const PORT = 8173;

module.exports = defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    env: { PORT: String(PORT) },
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
});
