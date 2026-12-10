import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: process.env.ET_TEST_URL ?? 'http://127.0.0.1:8083', browserName: 'chromium' },
  workers: 1,
  reporter: 'list',
});
