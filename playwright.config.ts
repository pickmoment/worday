import { defineConfig } from '@playwright/test'

const baseURL = 'http://localhost:4173/worday/'

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL,
    channel: 'chromium',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort --bypass-lock',
    url: baseURL,
  },
})
