import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { runtimeConfigSchema } from '../../server/schemas/runtime-config.schema'

const mockConfig = {
  public: {
    supabase: { url: 'http://127.0.0.1:54321', key: 'sb_publishable_unit_test' },
  },
  aiMockMode: 'true',
  openaiApiKey: '',
  anthropicApiKey: '',
  openaiEmbeddingModel: 'text-embedding-3-small',
  awsRegion: 'us-east-1',
  awsNotificationFunction: '',
}

describe('runtime configuration', () => {
  it('accepts mock mode without paid provider credentials', () => {
    const config = runtimeConfigSchema.parse(mockConfig)

    expect(config.aiMockMode).toBe(true)
    expect(config.openaiApiKey).toBe('')
    expect(config.anthropicApiKey).toBe('')
  })

  it('rejects live AI mode when provider credentials are absent', () => {
    const result = runtimeConfigSchema.safeParse({ ...mockConfig, aiMockMode: 'false' })

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['openaiApiKey'],
      ['anthropicApiKey'],
    ])
  })

  it('requires a deliberate choice to use mock AI with a hosted database', () => {
    const hosted = {
      ...mockConfig,
      public: {
        supabase: { ...mockConfig.public.supabase, url: 'https://example.supabase.co' },
      },
    }
    expect(runtimeConfigSchema.safeParse(hosted).error?.issues[0]?.path).toEqual([
      'allowHostedAiMocks',
    ])
    expect(runtimeConfigSchema.safeParse({ ...hosted, allowHostedAiMocks: 'true' }).success).toBe(
      true,
    )
  })

  it('rejects invalid boolean strings', () => {
    const result = runtimeConfigSchema.safeParse({ ...mockConfig, aiMockMode: 'enabled' })

    expect(result.error?.issues[0]?.path).toEqual(['aiMockMode'])
  })

  it.each(['not a URL', 'https://user:password@example.test', 'http://example.test'])(
    'rejects URL %s',
    (url) => {
      const result = runtimeConfigSchema.safeParse({
        ...mockConfig,
        public: { supabase: { ...mockConfig.public.supabase, url } },
      })

      expect(result.error?.issues[0]?.path).toEqual(['public', 'supabase', 'url'])
    },
  )

  it.each([
    ['', false],
    ['sb_secret_unit_test', false],
    ['not_a_supabase_key', false],
    [`example.${Buffer.from('{"role":"service_role"}').toString('base64url')}.example`, false],
    [`example.${Buffer.from('{"role":"anon"}').toString('base64url')}.example`, true],
  ])('validates local public key format for %s', (key, valid) => {
    const result = runtimeConfigSchema.safeParse({
      ...mockConfig,
      public: { supabase: { ...mockConfig.public.supabase, key } },
    })

    expect(result.success).toBe(valid)
  })
})
