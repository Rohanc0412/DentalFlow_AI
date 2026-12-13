import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { assistantChatSchema } from '~/shared/assistant.schema'
import type { Json } from '~/types/database.types'
import {
  embeddingModel,
  generateEmbeddings,
  lexicalScore,
} from '../../supabase/functions/_shared/embedding.service.ts'
import { estimateCost } from '../../supabase/functions/_shared/extraction.service.ts'
import {
  assistantAbstention,
  buildAssistantContext,
  hasConflictingPolicies,
  immediateAssistantResponse,
  retrieveAssistantKnowledge,
} from './assistant-retrieval.service'
import {
  ANSWER_PROMPT_VERSION,
  liveAnswerSettings,
  mockGroundedAnswer,
  routeGroundedAnswer,
} from './grounded-answer.service'

function integer(value: string, maximum: number) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw createError({ statusCode: 503, statusMessage: 'Assistant limits are unavailable.' })
  }
  return parsed
}

export async function askAssistant(event: H3Event, input: z.infer<typeof assistantChatSchema>) {
  const { clinicId, message, previousQuestion } = input
  const { client, user } = await requireClinicRole(event, clinicId, ['patient'])
  const runtime = useRuntimeConfig(event)
  const usage = requireDocumentStorage(event)
  // Nitro may deserialize runtime environment overrides as booleans.
  const mode = String(runtime.aiMockMode)
  const mock = mode === 'true'
  if (!mock && mode !== 'false') {
    throw createError({ statusCode: 503, statusMessage: 'Assistant configuration is unavailable.' })
  }
  const early = immediateAssistantResponse(message)
  const followUp =
    previousQuestion &&
    /^\s*(?:and|what about|how about|does that|is that)\b/i.test(message) &&
    !immediateAssistantResponse(previousQuestion)
  const question = followUp ? message + '\nPrevious topic: ' + previousQuestion : message
  const live = mock || early ? null : liveAnswerSettings(runtime)
  const reserved = await usage.rpc('reserve_assistant_usage', {
    clinic: clinicId,
    actor: user.id,
    kind: 'chat',
    per_minute: integer(runtime.assistantRequestsPerMinute, 100),
    reservation: live?.reserved ?? 0,
    daily_budget: integer(runtime.assistantDailyBudgetMicroUsd, 10_000_000),
  })
  if (reserved.error)
    throw createError({ statusCode: 503, statusMessage: 'Assistant quota is unavailable.' })
  if (!reserved.data)
    throw createError({
      statusCode: 429,
      statusMessage: 'Assistant limit reached. Please try again later or contact the clinic.',
    })

  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started)
  const metrics: Record<string, Json> = {
    outcome: 'error',
    mode: mock ? 'mock' : 'live',
    promptVersion: ANSWER_PROMPT_VERSION,
  }
  const attempts: Json[] = []
  try {
    if (early) {
      metrics.outcome = early.status
      return early
    }
    const minimum = Number(runtime.assistantMinimumSimilarity)
    if (!Number.isFinite(minimum) || minimum < 0 || minimum > 1) {
      throw createError({
        statusCode: 503,
        statusMessage: 'Assistant retrieval settings are unavailable.',
      })
    }
    let model: string
    let vector: string | undefined
    const deadline = AbortSignal.timeout(25_000)
    try {
      model = embeddingModel(mock, runtime.openaiEmbeddingModel)
      const embed = await generateEmbeddings([question], model, runtime.openaiApiKey, deadline)
      vector = embed.vectors[0]
      metrics.embeddingModel = model
      metrics.embeddingTokens = embed.tokens
      metrics.embeddingMs = elapsed()
      metrics.embeddingCostMicroUsd =
        embed.tokens === null
          ? mock
            ? 0
            : null
          : Math.ceil(embed.tokens * (model === 'text-embedding-3-small' ? 0.02 : 0.13))
    } catch {
      throw createError({
        statusCode: 503,
        statusMessage: 'Policy search is temporarily unavailable.',
      })
    }
    if (!vector)
      throw createError({
        statusCode: 503,
        statusMessage: 'Policy search is temporarily unavailable.',
      })
    const ranked = await retrieveAssistantKnowledge(client, clinicId, model, question, vector)
    metrics.vectorMs = ranked.vectorMs
    metrics.keywordMs = ranked.keywordMs
    metrics.vectorCandidates = ranked.vector.length
    metrics.keywordCandidates = ranked.keyword.length
    const fusionStarted = elapsed()
    const context = buildAssistantContext(question, ranked.vector, ranked.keyword, minimum)
    metrics.contextChunks = context.length
    metrics.fusionAndContextMs = elapsed() - fusionStarted
    if (
      !context.length ||
      hasConflictingPolicies(context) ||
      (followUp && lexicalScore(message, context.map(({ content }) => content).join(' ')) === 0)
    ) {
      metrics.outcome = 'insufficient'
      return assistantAbstention('insufficient')
    }
    const reply = live
      ? await routeGroundedAnswer(
          message,
          context,
          live.providers,
          deadline,
          (provider, actualModel, inputTokens, outputTokens, durationMs, outcome) =>
            attempts.push({
              provider,
              model: actualModel,
              inputTokens,
              outputTokens,
              durationMs,
              outcome,
              fallback: attempts.length > 0,
              estimatedCostMicroUsd: estimateCost(
                live.config,
                provider,
                inputTokens === null || outputTokens === null
                  ? null
                  : { inputTokens, outputTokens },
              ),
            }),
        )
      : mockGroundedAnswer(question, context)

    if (reply.sources.length) {
      // RLS evaluates publication and document version again after provider latency.
      const visible = await client
        .from('knowledge_chunks')
        .select('id, document_version')
        .eq('clinic_id', clinicId)
        .in(
          'id',
          reply.sources.map(({ id }) => id),
        )
        .abortSignal(AbortSignal.timeout(5000))
      if (
        visible.error ||
        !reply.sources.every(({ id, version }) =>
          visible.data.some((row) => row.id === id && row.document_version === version),
        )
      ) {
        metrics.outcome = 'source_stale'
        return assistantAbstention('insufficient')
      }
    }
    metrics.outcome = reply.status
    metrics.citations = reply.sources.length
    return reply
  } finally {
    await usage
      .from('assistant_usage')
      .update({ metrics: { ...metrics, attempts, durationMs: elapsed() } })
      .eq('id', reserved.data)
  }
}
