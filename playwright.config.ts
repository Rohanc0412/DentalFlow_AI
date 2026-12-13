import { defineConfig } from '@playwright/test'
import { appOrigin } from './tests/support/local-demo'

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL: appOrigin,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run dev -- --port ${new URL(appOrigin).port}`,
    url: appOrigin,
    env: { NUXT_AI_MOCK_MODE: 'true', NUXT_DOCUMENT_LINK_SECONDS: '5' },
    stdout: 'pipe',
  },
})
