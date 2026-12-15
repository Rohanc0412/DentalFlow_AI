import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '../../../types/database.types.ts'
import { workerMode } from '../_shared/worker-mode.ts'
import { chunkPolicy } from '../_shared/document-chunking.service.ts'
import {
  DEFAULT_EMBEDDING_MODEL,
  embeddingModel,
  generateEmbeddings,
} from '../_shared/embedding.service.ts'

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): void
}

const inputSchema = z.strictObject({
  clinic: z.uuid(),
  document: z.uuid(),
  expected_version: z.number().int().positive(),
  actor: z.uuid(),
})
const claimSchema = z.discriminatedUnion('ready', [
  z.object({ ready: z.literal(true) }),
  z.object({ ready: z.literal(false), lease: z.uuid(), content: z.string().min(1).max(12000) }),
])

function respond(status: number, outcome: string) {
  return Response.json({ outcome }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function authorized(request: Request) {
  const encoder = new TextEncoder()
  const expected = encoder.encode(Deno.env.get('KNOWLEDGE_WORKER_SECRET') ?? '')
  const supplied = encoder.encode(request.headers.get('x-knowledge-worker-secret') ?? '')
  return (
    expected.length >= 32 &&
    expected.length === supplied.length &&
    timingSafeEqual(expected, supplied)
  )
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return respond(405, 'method_not_allowed')
  if (!authorized(request)) return respond(401, 'unauthorized')
  const length = Number(request.headers.get('content-length'))
  if (!Number.isInteger(length) || length < 1 || length > 384)
    return respond(400, 'invalid_request')
  const input = inputSchema.safeParse(await request.json().catch(() => null))
  if (!input.success) return respond(400, 'invalid_request')

  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const mockSetting = workerMode(
    Deno.env.get('AI_MOCK_MODE'),
    Deno.env.get('DENO_DEPLOYMENT_ID'),
    'false',
  )
  const dailyBudget = z.coerce
    .number()
    .int()
    .min(1)
    .max(10_000_000)
    .safeParse(Deno.env.get('ASSISTANT_DAILY_BUDGET_MICRO_USD') ?? '200000')
  if (!url || !key || !dailyBudget.success || (mockSetting !== 'true' && mockSetting !== 'false')) {
    return respond(503, 'configuration')
  }
  const mock = mockSetting === 'true'
  const openaiApiKey = Deno.env.get('OPENAI_API_KEY')
  if (!mock && !openaiApiKey?.trim()) return respond(503, 'configuration')

  let model: string
  try {
    model = embeddingModel(mock, Deno.env.get('OPENAI_EMBEDDING_MODEL') ?? DEFAULT_EMBEDDING_MODEL)
  } catch {
    return respond(503, 'configuration')
  }
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (resource, init) => fetch(resource, { ...init, signal: AbortSignal.timeout(8000) }),
    },
  })
  const { clinic, document, actor } = input.data
  const claim = await client.rpc('claim_knowledge_ingestion', { ...input.data, model })
  if (claim.error) {
    const status = { '42501': 403, P0002: 404, '40001': 409 }[claim.error.code] ?? 503
    return respond(status, 'claim_rejected')
  }
  const parsed = claimSchema.safeParse(claim.data)
  if (!parsed.success) return respond(503, 'configuration')
  if (parsed.data.ready) return respond(200, 'ready')
  const { lease, content } = parsed.data
  const settlement = { clinic, document, lease, model }
  const started = performance.now()
  const reservation = await client.rpc('reserve_assistant_usage', {
    clinic,
    actor,
    kind: 'ingest',
    per_minute: 4,
    // At most two attempts for 48 chunks with bounded headings at the larger model's rate.
    reservation: mock ? 0 : 11_000,
    daily_budget: dailyBudget.data,
  })
  if (reservation.error || !reservation.data) {
    await client.rpc('settle_knowledge_ingestion', { ...settlement, chunks: null })
    return respond(reservation.error ? 503 : 429, 'usage_limit')
  }

  let tokens: number | null = null
  let reused = 0
  let status = 503
  let outcome = 'ingestion_failed'
  try {
    const chunks = await chunkPolicy(content)
    if (!chunks.length || chunks.length > 48) throw new Error('chunk_limit')
    const stored = await client
      .from('knowledge_chunks')
      .select('content_hash, embedding')
      .eq('clinic_id', clinic)
      .eq('document_id', document)
      .eq('embedding_model', model)
    if (stored.error) throw new Error('read_failed')
    const cache = new Map(
      stored.data.flatMap((entry) =>
        entry.content_hash && entry.embedding ? [[entry.content_hash, entry.embedding]] : [],
      ),
    )
    const pending = chunks.filter(({ hash }) => !cache.has(hash))
    reused = chunks.length - pending.length
    if (pending.length) {
      const embedded = await generateEmbeddings(
        pending.map(({ content, heading }) => (heading ? heading + '\n' + content : content)),
        model,
        openaiApiKey,
        AbortSignal.timeout(15_000),
      )
      tokens = embedded.tokens
      for (const [index, item] of pending.entries()) {
        const embedding = embedded.vectors[index]
        if (!embedding) throw new Error('missing_embedding')
        cache.set(item.hash, embedding)
      }
    }
    const result = await client.rpc('settle_knowledge_ingestion', {
      ...settlement,
      chunks: chunks.map((chunk) => ({ ...chunk, embedding: cache.get(chunk.hash) })),
    })
    if (result.error) throw new Error('settlement_failed')
    status = result.data ? 200 : 409
    outcome = result.data ? 'ready' : 'lease_lost'
  } catch {
    await client.rpc('settle_knowledge_ingestion', { ...settlement, chunks: null })
  }
  await client
    .from('assistant_usage')
    .update({
      metrics: {
        outcome,
        model,
        tokens,
        reused,
        durationMs: Math.round(performance.now() - started),
        estimatedCostMicroUsd:
          tokens === null
            ? mock
              ? 0
              : null
            : Math.ceil(tokens * (model === 'text-embedding-3-small' ? 0.02 : 0.13)),
      },
    })
    .eq('id', reservation.data)
  return respond(status, outcome)
})
