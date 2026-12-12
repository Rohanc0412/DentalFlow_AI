import { supabasePublicConfigSchema } from './server/schemas/runtime-config.schema'

const supabase = supabasePublicConfigSchema.partial().parse({
  url: process.env.NUXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || undefined,
  key: process.env.NUXT_PUBLIC_SUPABASE_KEY || process.env.SUPABASE_KEY || undefined,
})

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  experimental: { enforceModuleCompatibility: true },
  modules: ['@nuxt/eslint', '@nuxt/ui', '@nuxtjs/supabase'],
  css: ['~/assets/css/main.css'],
  typescript: { strict: true },
  ui: { fonts: false, colorMode: false },
  icon: { fallbackToApi: false },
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
    openaiApiKey: '',
    anthropicApiKey: '',
    awsRegion: 'us-east-1',
    awsNotificationFunction: '',
    openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
    aiMockMode: process.env.AI_MOCK_MODE ?? 'true',
  },
})
