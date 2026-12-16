import { z } from 'zod'
import { EXTRACTION_PROMPT_VERSION } from './intake-extraction.prompt.ts'
import { workerMode } from './worker-mode.ts'

const provider = z.enum(['openai', 'claude'])
const integer = (min: number, max: number, value: number) =>
  z.coerce.number().int().min(min).max(max).default(value)
const price = (value: number) => z.coerce.number().positive().max(1000).default(value)
const model = (value: string) =>
  z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_.-]{1,100}$/)
    .default(value)

const configSchema = z.object({
  AI_MOCK_MODE: z.enum(['true', 'false']),
  AI_PRIMARY_PROVIDER: provider.default('openai'),
  AI_FALLBACK_PROVIDER: provider.or(z.literal('none')).default('claude'),
  AI_OPENAI_MODEL: model('gpt-5.4-mini-2026-03-17'),
  AI_CLAUDE_MODEL: model('claude-haiku-4-5-20251001'),
  // Accept the old setting on existing workers while recording the prompt actually sent.
  AI_PROMPT_VERSION: z
    .enum(['intake-admin-v1', EXTRACTION_PROMPT_VERSION])
    .default(EXTRACTION_PROMPT_VERSION)
    .transform(() => EXTRACTION_PROMPT_VERSION),
  AI_MAX_INPUT_TOKENS: integer(1024, 40_000, 12_000),
  AI_MAX_OUTPUT_TOKENS: integer(512, 4096, 1600),
  AI_REQUEST_TIMEOUT_MS: integer(1000, 15_000, 12_000),
  AI_MAX_RETRIES: integer(0, 2, 1),
  AI_MAX_CALLS_PER_JOB: integer(1, 8, 6),
  AI_MAX_DOCUMENT_BYTES: integer(1024, 4 * 1024 * 1024, 2 * 1024 * 1024),
  AI_MAX_DOCUMENT_PAGES: integer(1, 20, 4),
  AI_JOB_BUDGET_MICRO_USD: integer(1, 1_000_000, 200_000),
  AI_DAILY_BUDGET_MICRO_USD: integer(1, 10_000_000, 500_000),
  AI_CLINIC_DAILY_CALLS: integer(1, 500, 30),
  AI_OPENAI_INPUT_PER_MILLION: price(0.75),
  AI_OPENAI_OUTPUT_PER_MILLION: price(4.5),
  AI_CLAUDE_INPUT_PER_MILLION: price(1),
  AI_CLAUDE_OUTPUT_PER_MILLION: price(5),
})

export type AIConfig = z.output<typeof configSchema>

export function readAIConfig(env: Record<string, string | undefined>) {
  const parsed = configSchema.safeParse({
    ...env,
    AI_MOCK_MODE: workerMode(env.AI_MOCK_MODE, env.DENO_DEPLOYMENT_ID, 'true'),
  })
  if (!parsed.success) return null
  const config = parsed.data
  if (config.AI_MOCK_MODE === 'false' && config.AI_PRIMARY_PROVIDER === config.AI_FALLBACK_PROVIDER)
    return null
  return config
}
