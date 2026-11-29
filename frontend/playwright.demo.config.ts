import { defineConfig } from '@playwright/test';
/** A disposable Compose stack; fresh CLI account and real API responses only. */
export default defineConfig({
  testDir: './e2e-demo', timeout: 90000, workers: 1, reporter: 'list',
  outputDir: 'test-results-demo',
  use: { baseURL: 'http://localhost:5173', timezoneId: 'Europe/Moscow', viewport: { width: 1440, height: 1000 } },
});
