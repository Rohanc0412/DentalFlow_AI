import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '~': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'json-summary'],
      include: [
        'server/**/*.ts',
        'shared/**/*.ts',
        'composables/**/*.ts',
        'middleware/**/*.ts',
        'utils/**/*.ts',
        'supabase/functions/**/*.ts',
        'aws/notification-lambda/**/*.ts',
      ],
    },
  },
})
