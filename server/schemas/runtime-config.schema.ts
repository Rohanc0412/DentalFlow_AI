import { Buffer } from 'node:buffer'
import { z } from 'zod'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])
const booleanSetting = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true')

function isPublishableKey(key: string): boolean {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true

  // Local Supabase can also provide a legacy anon JWT. Reject service-role JWTs here.
  const [header, payload, signature, extra] = key.split('.')
  if (!header || !payload || !signature || extra !== undefined) return false

  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return z.object({ role: z.literal('anon') }).safeParse(claims).success
  } catch {
    return false
  }
}

export const supabasePublicConfigSchema = z.object({
  url: z.string().refine((url) => {
    const parsedUrl = URL.parse(url)
    return Boolean(
      parsedUrl &&
      (parsedUrl.protocol === 'https:' ||
        (parsedUrl.protocol === 'http:' && LOOPBACK_HOSTS.has(parsedUrl.hostname))) &&
      !parsedUrl.username &&
      !parsedUrl.password &&
      !parsedUrl.search &&
      !parsedUrl.hash,
    )
  }, 'Use an HTTPS Supabase API URL or a local HTTP URL without credentials'),
  key: z.string().refine(isPublishableKey, 'Use a Supabase publishable or anon key'),
})

export const runtimeConfigSchema = z
  .object({
    public: z.object({ supabase: supabasePublicConfigSchema }),
    aiMockMode: booleanSetting,
    allowHostedAiMocks: booleanSetting.default(false),
    openaiApiKey: z.string().trim(),
    anthropicApiKey: z.string().trim(),
    openaiEmbeddingModel: z.string().trim().min(1),
    awsRegion: z.string().trim().min(1),
    awsNotificationFunction: z.string().trim(),
  })
  .refine(
    (config) =>
      !config.aiMockMode ||
      config.allowHostedAiMocks ||
      LOOPBACK_HOSTS.has(URL.parse(config.public.supabase.url)?.hostname ?? ''),
    {
      path: ['allowHostedAiMocks'],
      message: 'Explicitly enable hosted AI mocks, or configure live mode with provider keys',
    },
  )
  .refine((config) => config.aiMockMode || config.openaiApiKey.length > 0, {
    path: ['openaiApiKey'],
    message: 'Set the OpenAI API key when AI mock mode is disabled',
  })
  .refine((config) => config.aiMockMode || config.anthropicApiKey.length > 0, {
    path: ['anthropicApiKey'],
    message: 'Set the Anthropic API key when AI mock mode is disabled',
  })
