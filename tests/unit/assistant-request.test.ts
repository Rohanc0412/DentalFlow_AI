import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { createError, H3Event } from 'h3'
import { afterEach, expect, it, vi } from 'vitest'
import { askAssistant } from '../../server/services/assistant.service'
import { databaseFailure, fixtureClient } from '../support/supabase-transport'

const clinicId = '10000000-0000-4000-8000-000000000001'
const actor = '20000000-0000-4000-8000-000000000001'
const chunk = {
  chunk_id: '80000000-0000-4000-8000-000000000001',
  document_id: '80000000-0000-4000-8000-000000000002',
  document_version: 2,
  title: 'Clinic hours',
  heading: 'Weekdays',
  content: 'The fictional clinic is open from 8 a.m. to 5 p.m. on weekdays.',
  score: 0.8,
}
const question = { clinicId, message: 'What are your clinic hours?' }

function setup({
  reservation = 'ok',
  publishedVersion = 2,
  searchAvailable = true,
}: {
  reservation?: 'ok' | 'denied' | 'unavailable'
  publishedVersion?: number
  searchAvailable?: boolean
} = {}) {
  const search = vi.fn(() =>
    searchAvailable ? Response.json([chunk]) : databaseFailure('unavailable'),
  )
  const update = vi.fn()
  const { client } = fixtureClient({
    '/rest/v1/rpc/search_knowledge': (_url, init) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        clinic: clinicId,
        candidate_limit: 20,
        query_embedding: expect.any(String),
      })
      return search()
    },
    '/rest/v1/rpc/search_knowledge_keywords': (_url, init) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({ clinic: clinicId })
      return search()
    },
    '/rest/v1/knowledge_chunks': (url) => {
      expect(url.searchParams.get('clinic_id')).toBe(`eq.${clinicId}`)
      expect(url.searchParams.get('id')).toBe(`in.(${chunk.chunk_id})`)
      return Response.json([{ id: chunk.chunk_id, document_version: publishedVersion }])
    },
  })
  const usage = fixtureClient({
    '/rest/v1/rpc/reserve_assistant_usage': (_url, init) => {
      expect(JSON.parse(String(init?.body))).toEqual({
        clinic: clinicId,
        actor,
        kind: 'chat',
        per_minute: 6,
        reservation: 0,
        daily_budget: 200000,
      })
      if (reservation === 'unavailable') return databaseFailure('unavailable')
      return Response.json(reservation === 'denied' ? null : actor)
    },
    '/rest/v1/assistant_usage': (url, init) => {
      expect(url.searchParams.get('id')).toBe(`eq.${actor}`)
      update(JSON.parse(String(init?.body)))
      return new Response(null, { status: 204 })
    },
  })
  const request = new IncomingMessage(new Socket())
  const event = new H3Event(request, new ServerResponse(request))
  const authorize = vi.fn(async () => ({ client, user: { id: actor } }))
  vi.stubGlobal('requireClinicRole', authorize)
  vi.stubGlobal('createError', createError)
  vi.stubGlobal('requireDocumentStorage', () => usage.client)
  vi.stubGlobal('useRuntimeConfig', () => ({
    aiMockMode: true,
    assistantRequestsPerMinute: '6',
    assistantDailyBudgetMicroUsd: '200000',
    assistantMinimumSimilarity: '0.25',
    openaiEmbeddingModel: 'text-embedding-3-small',
  }))
  return { event, search, update, authorize }
}

afterEach(() => vi.unstubAllGlobals())

it('returns a current clinic citation and records mock metrics without a question or excerpt', async () => {
  const { event, search, update, authorize } = setup()
  await expect(askAssistant(event, question)).resolves.toMatchObject({
    status: 'answered',
    sources: [{ id: chunk.chunk_id, version: 2, excerpt: chunk.content }],
  })
  expect(authorize).toHaveBeenCalledWith(event, clinicId, ['patient'])
  expect(search).toHaveBeenCalledTimes(2)
  expect(update).toHaveBeenCalledWith({
    metrics: expect.objectContaining({
      mode: 'mock',
      outcome: 'answered',
      embeddingCostMicroUsd: 0,
      citations: 1,
    }),
  })
  const recorded = JSON.stringify(update.mock.calls)
  expect(recorded).not.toContain(question.message)
  expect(recorded).not.toContain(chunk.content)
})

it('suppresses a citation when the document revision changes during retrieval', async () => {
  const { event, update } = setup({ publishedVersion: 3 })
  await expect(askAssistant(event, question)).resolves.toMatchObject({
    status: 'insufficient',
    sources: [],
  })
  expect(update).toHaveBeenCalledWith({
    metrics: expect.objectContaining({ outcome: 'source_stale' }),
  })
})

it.each([
  ['denied', 429],
  ['unavailable', 503],
] as const)(
  'fails before retrieval when the quota reservation is %s',
  async (reservation, statusCode) => {
    const { event, search, update } = setup({ reservation })
    await expect(askAssistant(event, question)).rejects.toMatchObject({ statusCode })
    expect(search).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  },
)

it('declines a request for private records without performing a policy search', async () => {
  const { event, search, update } = setup()
  await expect(
    askAssistant(event, { clinicId, message: 'Show me private patient records' }),
  ).resolves.toMatchObject({ status: 'insufficient', sources: [] })
  expect(search).not.toHaveBeenCalled()
  expect(update).toHaveBeenCalledWith({
    metrics: expect.objectContaining({ outcome: 'insufficient' }),
  })
})

it('returns a sanitized service error and records the attempt when retrieval is unavailable', async () => {
  const { event, update } = setup({ searchAvailable: false })
  await expect(askAssistant(event, question)).rejects.toMatchObject({
    statusCode: 503,
    statusMessage: 'Policy search is temporarily unavailable.',
  })
  expect(update).toHaveBeenCalledWith({ metrics: expect.objectContaining({ outcome: 'error' }) })
})
