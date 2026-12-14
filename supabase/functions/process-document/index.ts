import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '../../../types/database.types.ts'
import { readAIConfig } from '../_shared/ai-config.ts'
import { ProviderError } from '../_shared/ai-provider.ts'
import { createHttpProvider } from '../_shared/http-ai.provider.ts'
import { mockProvider } from '../_shared/mock-ai.provider.ts'
import {
  DocumentInputError,
  prepareDocument,
  validateDocumentMetadata,
} from '../_shared/document-preparation.service.ts'
import { estimateCost, extractDocument, UsageLimitError } from '../_shared/extraction.service.ts'
import { EXTRACTION_SCHEMA_VERSION } from '../_shared/intake-extraction.schema.ts'

declare const Deno: {
  env: { get(name: string): string | undefined; toObject(): Record<string, string> }
  serve(handler: (request: Request) => Promise<Response>): void
}

const invocationSchema = z.strictObject({ documentId: z.uuid().optional() })
const encoder = new TextEncoder()

function authorized(request: Request, secret: string | undefined) {
  const supplied = request.headers.get('x-document-worker-secret') ?? ''
  if (!secret || secret.length < 32 || supplied.length !== secret.length) return false
  const expected = encoder.encode(secret)
  const candidate = encoder.encode(supplied)
  return expected.length === candidate.length && timingSafeEqual(expected, candidate)
}

function respond(status: number, outcome: string) {
  return Response.json({ outcome }, { status, headers: { 'Cache-Control': 'no-store' } })
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return respond(405, 'method_not_allowed')
  if (!authorized(request, Deno.env.get('DOCUMENT_WORKER_SECRET')))
    return respond(401, 'unauthorized')
  const reader = request.body?.getReader()
  if (!reader) return respond(400, 'invalid_request')
  let raw = ''
  try {
    const decoder = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value.byteLength > 256 || raw.length + value.byteLength > 256) {
        void reader.cancel().catch(() => {})
        return respond(400, 'invalid_request')
      }
      raw += decoder.decode(value, { stream: true })
    }
    raw += decoder.decode()
  } catch {
    return respond(400, 'invalid_request')
  } finally {
    reader.releaseLock()
  }
  let input: unknown
  try {
    input = JSON.parse(raw)
  } catch {
    return respond(400, 'invalid_request')
  }
  const parsed = invocationSchema.safeParse(input)
  if (!parsed.success) return respond(400, 'invalid_request')
  const config = readAIConfig(Deno.env.toObject())
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!config || !url || !serviceKey) return respond(503, 'configuration')
  const mock = config.AI_MOCK_MODE === 'true'
  const keys = { openai: Deno.env.get('OPENAI_API_KEY'), claude: Deno.env.get('ANTHROPIC_API_KEY') }
  const names = [config.AI_PRIMARY_PROVIDER]
  if (config.AI_FALLBACK_PROVIDER !== 'none') names.push(config.AI_FALLBACK_PROVIDER)
  if (!mock && names.some((name) => !keys[name]?.trim()))
    return respond(503, 'missing_provider_credentials')
  const providers = mock
    ? [mockProvider]
    : names.map((name) => createHttpProvider(name, keys[name], config))

  const client = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(10_000)
        const callerSignal =
          init && 'signal' in init && init.signal instanceof AbortSignal ? init.signal : null
        return fetch(input, {
          ...init,
          signal: callerSignal ? AbortSignal.any([timeout, callerSignal]) : timeout,
        })
      },
    },
  })
  const claim = await client.rpc('claim_document_job', {
    lease_seconds: 100,
    target_document: parsed.data.documentId,
  })
  if (claim.error) return respond(503, 'worker_unavailable')
  const job = claim.data[0]
  if (!job) return respond(200, 'idle')

  const deadline = AbortSignal.timeout(55_000)
  const started = performance.now()
  const lease = { target_job: job.job_id, claim_attempt: job.attempt }
  try {
    const lookup = await client
      .from('documents')
      .select('id, clinic_id, patient_id, size_bytes, storage_path, content_type, content_sha256')
      .eq('id', job.document_id)
      .eq('storage_state', 'ready')
      .maybeSingle()
    if (lookup.error) throw new Error('storage_unavailable')
    // The job/document and document/patient composite foreign keys bind these tenant IDs.
    const metadata = validateDocumentMetadata(lookup.data, job.object_path, config)
    const storage = await client.storage.from('patient-documents').download(metadata.storage_path)
    if (storage.error) {
      const status = 'statusCode' in storage.error ? storage.error.statusCode : undefined
      if (status === '404' || status === 'NoSuchKey')
        throw new DocumentInputError('unreadable_document')
      throw new Error('storage_unavailable')
    }
    const document = await prepareDocument(storage.data, metadata, config)
    const result = await extractDocument({
      document,
      config,
      providers,
      deadline,
      async reserve({ provider, fallback }) {
        const reservation = estimateCost(config, provider.name, {
          inputTokens: config.AI_MAX_INPUT_TOKENS,
          outputTokens: config.AI_MAX_OUTPUT_TOKENS,
        })
        if (!reservation) throw new Error('configuration')
        const reserved = await client.rpc('reserve_extraction_usage', {
          ...lease,
          provider_name: provider.name,
          model_name: provider.model,
          fallback,
          reservation,
          job_budget: config.AI_JOB_BUDGET_MICRO_USD,
          daily_budget: config.AI_DAILY_BUDGET_MICRO_USD,
          job_calls: config.AI_MAX_CALLS_PER_JOB,
          clinic_calls: config.AI_CLINIC_DAILY_CALLS,
        })
        if (reserved.error) throw new Error('storage_unavailable')
        return reserved.data
      },
      async record(id, call, result) {
        const stored = await client
          .from('extraction_usage')
          .update({
            outcome: result.outcome,
            duration_ms: result.durationMs,
            input_tokens: result.usage?.inputTokens ?? null,
            output_tokens: result.usage?.outputTokens ?? null,
            estimated_cost_micro_usd: estimateCost(config, call.provider.name, result.usage),
          })
          .eq('id', id)
          .eq('job_id', job.job_id)
          .eq('claim_attempt', job.attempt)
          .eq('outcome', 'reserved')
        if (stored.error) throw new Error('storage_unavailable')
      },
    })
    const settled = await client.rpc('settle_document_extraction', {
      ...lease,
      outcome: 'success',
      extraction: {
        original: result.original,
        flags: result.flags,
        model: result.model,
        provider: result.provider,
        promptVersion: config.AI_PROMPT_VERSION,
        schemaVersion: EXTRACTION_SCHEMA_VERSION,
        processingMs: Math.round(performance.now() - started),
        fallback: result.fallback,
        inputTokens: result.usage?.inputTokens ?? null,
        outputTokens: result.usage?.outputTokens ?? null,
        cost: estimateCost(config, result.provider, result.usage),
      },
    })
    if (settled.error) return respond(503, 'worker_unavailable')
    return respond(200, settled.data ? 'review_required' : 'lease_lost')
  } catch (error) {
    const failure =
      error instanceof DocumentInputError
        ? error.code
        : error instanceof UsageLimitError
          ? 'budget_limit'
          : error instanceof ProviderError
            ? error.code === 'input_limit'
              ? 'document_limit'
              : error.code
            : 'storage_unavailable'
    const retry =
      failure === 'transient' || failure === 'timeout' || failure === 'storage_unavailable'
    const settled = await client.rpc('settle_document_extraction', {
      ...lease,
      outcome: retry ? 'temporary' : 'permanent',
      failure,
    })
    if (settled.error) return respond(503, 'worker_unavailable')
    return respond(200, settled.data ? failure : 'lease_lost')
  }
})
