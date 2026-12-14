import { z } from 'zod'
import { ProviderError } from './ai-provider.ts'

export const EMBEDDING_DIMENSIONS = 1536
export const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small'
const MOCK_MODEL = 'dentalflow-mock-embedding-v1'
const models = z.enum(['text-embedding-3-small', 'text-embedding-3-large'])
const vectorSchema = z
  .array(z.number().finite())
  .length(EMBEDDING_DIMENSIONS)
  .refine(
    (values) =>
      values.some((value) => Math.abs(value) >= 1e-35) &&
      values.every((value) => Math.abs(value) <= 1e10),
  )

export function embeddingModel(mock: boolean, model: string) {
  return mock ? MOCK_MODEL : models.parse(model)
}

const terms = [
  ['hours', 'opening', 'open', 'close', 'weekends', 'weekdays', 'schedule'],
  ['booking', 'book', 'reserve'],
  ['rescheduling', 'reschedule', 'move'],
  ['cancellation', 'cancel', 'cancelling'],
  ['documents', 'paperwork', 'identification', 'bring'],
  ['registration', 'register', 'newcomer'],
  ['contact', 'phone', 'call', 'email', 'telephone'],
  ['billing', 'bill', 'invoice'],
  ['payment', 'pay', 'cards'],
  ['insurance', 'insurer', 'plans'],
  ['accessibility', 'wheelchair', 'accessible'],
  ['location', 'address', 'directions', 'located'],
  ['portal', 'online'],
  ['intake', 'questionnaire', 'forms'],
  ['parking', 'park'],
  ['services', 'offer', 'available'],
] as const

const aliases = new Map<string, string>(
  terms.flatMap(([canonical, ...aliases]) =>
    [canonical, ...aliases].map((alias) => [alias, canonical]),
  ),
)
const ignored = new Set(
  'what when where how can could should would does do is are the to i my we me you your of at in for a an on with which this that please and need find tell instructions appointment appointments visit clinic dental about use previous topic'.split(
    ' ',
  ),
)

export function searchTerms(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/['’]s\b/g, '')
      .replace(/\bphone number\b/g, 'phone')
      .match(/[a-z0-9]+/g) ?? []
  ).flatMap((word) => (ignored.has(word) ? [] : [aliases.get(word) ?? word]))
}

export function lexicalScore(question: string, content: string) {
  const target = new Set(lexicalTerms(content))
  return [...new Set(lexicalTerms(question))].filter((term) => target.has(term)).length
}

export function lexicalTerms(text: string) {
  return searchTerms(text.replace(/\b(accept|offer|request)s\b/gi, '$1')).filter(
    (term) => term !== 'demo',
  )
}

function mockVector(text: string): number[] {
  const vector: number[] = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0)
  for (const term of new Set(searchTerms(text))) {
    let hash = 2166136261
    for (const char of term) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
    const index = (hash >>> 0) % (EMBEDDING_DIMENSIONS - 1)
    vector[index] = (vector[index] ?? 0) + (aliases.has(term) ? 3 : 1)
  }
  vector[EMBEDDING_DIMENSIONS - 1] = 0.01
  return vector
}

const responseSchema = z.object({
  model: models,
  usage: z.object({ prompt_tokens: z.number().int().nonnegative() }),
  data: z.array(z.object({ embedding: vectorSchema, index: z.number().int().nonnegative() })),
})

export async function generateEmbeddings(
  texts: string[],
  model: string,
  apiKey: string | undefined,
  signal: AbortSignal,
  request = fetch,
) {
  if (
    !texts.length ||
    texts.length > 48 ||
    texts.some((text) => !text.trim() || text.length > 6000)
  ) {
    throw new ProviderError('input_limit')
  }
  if (model === MOCK_MODEL) {
    return { vectors: texts.map((text) => JSON.stringify(mockVector(text))), tokens: null }
  }
  if (!apiKey?.trim()) throw new ProviderError('configuration')
  const payload = {
    model: models.parse(model),
    dimensions: EMBEDDING_DIMENSIONS,
    input: texts,
    encoding_format: 'float',
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(6000)])
    try {
      const response = await request('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        redirect: 'error',
        signal: timeout,
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        await response.body?.cancel().catch(() => {})
        throw new ProviderError(
          response.status === 429 || response.status >= 500 ? 'transient' : 'provider',
        )
      }
      const result = responseSchema.safeParse(await response.json().catch(() => null))
      if (!result.success || result.data.model !== model) throw new ProviderError('invalid_output')
      const embeddings = result.data.data.sort((a, b) => a.index - b.index)
      if (
        embeddings.length !== texts.length ||
        embeddings.some((item, index) => item.index !== index)
      ) {
        throw new ProviderError('invalid_output')
      }
      return {
        vectors: embeddings.map(({ embedding }) => JSON.stringify(embedding)),
        tokens: result.data.usage.prompt_tokens,
      }
    } catch (error) {
      const failure =
        error instanceof ProviderError
          ? error
          : new ProviderError(timeout.aborted ? 'timeout' : 'transient')
      if (signal.aborted || attempt > 0 || !['timeout', 'transient'].includes(failure.code))
        throw failure
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
  throw new ProviderError('transient')
}
