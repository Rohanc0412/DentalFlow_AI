import { fileURLToPath } from 'node:url'
import portalIcons from './assets/icons/portal.json'
import { supabasePublicConfigSchema } from './server/schemas/runtime-config.schema'

const supabase = supabasePublicConfigSchema.partial().parse({
  url: process.env.NUXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || undefined,
  key: process.env.NUXT_PUBLIC_SUPABASE_KEY || process.env.SUPABASE_KEY || undefined,
})

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  // Keep the dev server from regenerating templates while Nitro bundles a production build.
  buildDir: process.env.NODE_ENV === 'development' ? '.cache/nuxt-dev' : '.nuxt',
  devtools: { enabled: false },
  experimental: { enforceModuleCompatibility: true },
  modules: ['@nuxt/eslint', '@nuxt/ui', '@nuxtjs/supabase'],
  css: ['~/assets/css/main.css'],
  typescript: {
    strict: true,
    // The local worker runs shared server modules with Node's TypeScript stripping.
    tsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
  },
  ui: { fonts: false, colorMode: false },
  icon: {
    fallbackToApi: false,
    customCollections: [portalIcons],
    clientBundle: { icons: Object.keys(portalIcons.icons).map((name) => 'portal:' + name) },
  },
  hooks: {
    'nitro:config'(config) {
      // Nuxt's fallback config type omits Nitro's runtime error-handler option.
      const nitro: typeof config & { errorHandler?: string | string[] } = config
      const handlers = nitro.errorHandler ? [nitro.errorHandler].flat() : []
      nitro.errorHandler = [
        fileURLToPath(new URL('./server/api-error-handler.ts', import.meta.url)).replaceAll(
          '\\',
          '/',
        ),
        ...handlers,
      ]
    },
    'app:resolve'(app) {
      // Auth and the Realtime relay use Nitro; the browser needs no Supabase plugin.
      app.plugins = app.plugins.filter(
        ({ src }) => !src.endsWith('/@nuxtjs/supabase/dist/runtime/plugins/supabase.client.js'),
      )
    },
  },
  vite: {
    optimizeDeps: {
      // Rebuild the dev-only dependency cache so stale Nuxt manifest imports are not reused.
      force: true,
      include: ['zod', 'chart.js/auto'],
    },
    build: {
      rollupOptions: {
        onwarn(warning, warn) {
          // Zod 4.6.7 mentions @__PURE__ in two explanatory comments. Rollup already removes them.
          const zodCore = '/node_modules/zod/v4/core/'
          const file = warning.id?.replaceAll('\\', '/')
          if (
            warning.code === 'INVALID_ANNOTATION' &&
            ((file?.endsWith(zodCore + 'util.js') && warning.message.includes('Wrapped in a')) ||
              (file?.endsWith(zodCore + 'regexes.js') &&
                warning.message.includes('Anchors a pattern source')))
          ) {
            return
          }
          warn(warning)
        },
      },
    },
  },
  supabase: {
    url: supabase.url ?? '',
    key: supabase.key ?? '',
    redirect: false,
    // Nitro owns the cookie session and does not serialize it into the page payload.
    useSsrCookies: false,
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
  },
  runtimeConfig: {
    documentStorageSecret: '',
    documentLinkSeconds: '60',
    openaiApiKey: '',
    anthropicApiKey: '',
    awsRegion: 'us-east-1',
    awsNotificationFunction: '',
    openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
    aiMockMode: process.env.AI_MOCK_MODE ?? 'false',
    allowHostedAiMocks: 'false',
    assistantOpenaiModel: 'gpt-5.4-mini-2026-03-17',
    assistantClaudeModel: 'claude-haiku-4-5-20251001',
    assistantOpenaiInputPerMillion: '0.75',
    assistantOpenaiOutputPerMillion: '4.5',
    assistantClaudeInputPerMillion: '1',
    assistantClaudeOutputPerMillion: '5',
    assistantPrimaryProvider: 'openai',
    assistantFallbackProvider: 'claude',
    assistantDailyBudgetMicroUsd: '200000',
    assistantRequestsPerMinute: '6',
    assistantMinimumSimilarity: '0.25',
    knowledgeWorkerSecret: '',
  },
})
