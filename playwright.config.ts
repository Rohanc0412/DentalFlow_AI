import { defineConfig } from '@playwright/test'
import { appOrigin } from './tests/support/local-demo'

const supabaseOrigin =
  process.env.NUXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(supabaseOrigin)) {
  throw new Error('Browser verification requires a local Supabase API on 127.0.0.1.')
}

export default defineConfig({
  testDir: './tests/e2e',
  // The seeded accounts, outbox dispatcher and worker quotas share a disposable Supabase stack.
  workers: 1,
  use: {
    baseURL: appOrigin,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run dev -- --port ${new URL(appOrigin).port}`,
    url: appOrigin,
    env: {
      NUXT_PUBLIC_SUPABASE_URL: supabaseOrigin,
      NUXT_AI_MOCK_MODE: 'true',
      NUXT_DOCUMENT_LINK_SECONDS: '5',
    },
    stdout: 'pipe',
  },
})
