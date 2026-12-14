import type { AIConfig } from './ai-config.ts'
import { ProviderError, type AIProvider, type DocumentInput, type Usage } from './ai-provider.ts'
import {
  extractionFieldSchema,
  extractionOutputSchema,
  intakeExtractionSchema,
} from './intake-extraction.schema.ts'

export class UsageLimitError extends Error {
  constructor() {
    super('budget_limit')
  }
}

export type ProviderCall = {
  provider: AIProvider
  fallback: boolean
}
export type ProviderCallResult = {
  usage: Usage | null
  durationMs: number
  outcome: 'success' | ProviderError['code']
}

function validateExtraction(output: unknown, document: DocumentInput, usage: Usage | null) {
  const original = extractionOutputSchema.safeParse(output)
  const validated = intakeExtractionSchema.safeParse(output)
  if (!original.success || !validated.success) throw new ProviderError('invalid_output', usage)
  const fields = validated.data

  const comparable = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim()
  const source = document.kind === 'text' ? comparable(document.text) : null
  for (const evidence of original.data.evidence) {
    if (
      document.kind === 'text' &&
      (evidence.page !== null || !source?.includes(comparable(evidence.quote)))
    ) {
      throw new ProviderError('invalid_output', usage)
    }
    if (document.kind === 'visual' && evidence.page !== null && evidence.page > document.pages) {
      throw new ProviderError('invalid_output', usage)
    }
  }
  if (fields.ambiguousFields.some((field) => fields[field] !== null)) {
    throw new ProviderError('invalid_output', usage)
  }
  if (
    source &&
    extractionFieldSchema.options.some(
      (key) => fields[key] !== null && !fields.evidence.some(({ field }) => field === key),
    )
  ) {
    throw new ProviderError('invalid_output', usage)
  }
  const missingFields = extractionFieldSchema.options.filter((field) => fields[field] === null)
  const ambiguousFields = [...new Set(fields.ambiguousFields)]
  return { original: original.data, flags: { missingFields, ambiguousFields } }
}

function isTransient(code: ProviderError['code']) {
  return code === 'timeout' || code === 'transient'
}

export async function extractDocument(options: {
  document: DocumentInput
  config: AIConfig
  providers: AIProvider[]
  deadline: AbortSignal
  reserve: (call: ProviderCall) => Promise<string | null>
  record: (id: string, call: ProviderCall, result: ProviderCallResult) => Promise<void>
}) {
  const { document, config, providers, deadline, reserve, record } = options
  let lastError = new ProviderError('configuration')
  for (const [index, provider] of providers.entries()) {
    const fallback = index > 0
    for (let retry = 0; retry <= config.AI_MAX_RETRIES; retry++) {
      if (deadline.aborted) throw new ProviderError('timeout')
      const call = { provider, fallback }
      const id = provider.name === 'mock' ? null : await reserve(call)
      if (provider.name !== 'mock' && !id) throw new UsageLimitError()
      const started = performance.now()
      const signal = AbortSignal.any([deadline, AbortSignal.timeout(config.AI_REQUEST_TIMEOUT_MS)])
      let result: Awaited<ReturnType<AIProvider['extractIntake']>>
      let validated: ReturnType<typeof validateExtraction>
      try {
        result = await provider.extractIntake(document, signal)
        validated = validateExtraction(result.output, document, result.usage)
      } catch (error) {
        lastError = error instanceof ProviderError ? error : new ProviderError('provider')
        if (id)
          await record(id, call, {
            outcome: lastError.code,
            usage: lastError.usage,
            durationMs: Math.round(performance.now() - started),
          })
        if (!isTransient(lastError.code)) break
        continue
      }
      if (id)
        await record(id, call, {
          outcome: 'success',
          usage: result.usage,
          durationMs: Math.round(performance.now() - started),
        })
      return {
        ...validated,
        provider: provider.name,
        model: result.model,
        usage: result.usage,
        fallback,
      }
    }
  }
  throw lastError
}

export function estimateCost(config: AIConfig, provider: AIProvider['name'], usage: Usage | null) {
  if (!usage || provider === 'mock') return null
  const input =
    provider === 'openai' ? config.AI_OPENAI_INPUT_PER_MILLION : config.AI_CLAUDE_INPUT_PER_MILLION
  const output =
    provider === 'openai'
      ? config.AI_OPENAI_OUTPUT_PER_MILLION
      : config.AI_CLAUDE_OUTPUT_PER_MILLION
  return Math.ceil(usage.inputTokens * input + usage.outputTokens * output)
}
