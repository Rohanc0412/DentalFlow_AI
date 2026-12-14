import { createHash } from 'node:crypto'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  processMockDocument,
  recoverDocumentObjects,
} from '../../server/services/document-job.service'
import { dispatchNotifications } from '../../supabase/functions/_shared/notification-dispatch.service'
import { COMPLETE_INTAKE } from '../support/extraction-fixtures'
import {
  databaseFailure,
  fixtureClient,
  fixtureSupabaseKey,
  fixtureSupabaseUrl,
  fixtureTransport,
} from '../support/supabase-transport'

type Handler = (request: Request) => Promise<Response>
const workerSecret = 'synthetic-worker-secret-for-unit-tests'
const clinic = '10000000-0000-4000-8000-000000000001'
const patient = '30000000-0000-4000-8000-000000000001'
const doc = '60000000-0000-4000-8000-000000000001'
const job = '70000000-0000-4000-8000-000000000001'
const path = `${clinic}/${patient}/${doc}.txt`
const claimed = { job_id: job, document_id: doc, attempt: 2, object_path: path }
const notificationClaim = { job_id: job, claim_id: doc, event_type: 'booking_confirmation' }
const payload = {
  jobId: job,
  clinicId: clinic,
  eventType: 'booking_confirmation',
  clinicName: 'Synthetic Clinic',
  recipient: 'patient.a@example.invalid',
  timeZone: 'America/New_York',
  startsAt: '2030-03-12T13:00:00+00:00',
}
const metadata = {
  id: doc,
  clinic_id: clinic,
  patient_id: patient,
  storage_path: path,
  content_type: 'text/plain',
  size_bytes: Buffer.byteLength(COMPLETE_INTAKE),
  content_sha256: createHash('sha256').update(COMPLETE_INTAKE).digest('hex'),
}
const settings = {
  batchSize: 3,
  paceSends: false,
  invocationId: 'synthetic-invocation',
  get deadline() {
    return performance.now() + 60_000
  },
}

let environment: Record<string, string>
let documentWorker: Handler
let notificationWorker: Handler

function stubRuntime(serve: (handler: Handler) => void = () => {}) {
  vi.stubGlobal('Deno', {
    serve,
    env: {
      get: (name: string) => environment[name],
      toObject: () => environment,
    },
  })
}

beforeAll(async () => {
  stubRuntime((handler) => {
    documentWorker = handler
  })
  await import('../../supabase/functions/process-document/index')
  stubRuntime((handler) => {
    notificationWorker = handler
  })
  await import('../../supabase/functions/dispatch-notifications/index')
  vi.unstubAllGlobals()
})

beforeEach(() => {
  environment = {
    SUPABASE_URL: fixtureSupabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: fixtureSupabaseKey,
    DOCUMENT_WORKER_SECRET: workerSecret,
    NOTIFICATION_WORKER_SECRET: workerSecret,
    AI_MOCK_MODE: 'true',
    NOTIFICATION_PROVIDER: 'mock',
    NOTIFICATION_MOCK_RECIPIENTS: payload.recipient,
  }
  stubRuntime()
  vi.spyOn(console, 'info').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function invocation(kind: 'document' | 'notification', body?: string, secret = workerSecret) {
  return new Request(fixtureSupabaseUrl, {
    method: 'POST',
    body,
    headers: { [`x-${kind}-worker-secret`]: secret },
  })
}

describe('document worker entry point', () => {
  it('checks method, worker secret, request shape, size and configuration before claiming', async () => {
    const fetch = fixtureTransport({})
    vi.stubGlobal('fetch', fetch)
    expect((await documentWorker(new Request(fixtureSupabaseUrl))).status).toBe(405)
    expect((await documentWorker(invocation('document', '{}', 'incorrect'))).status).toBe(401)
    for (const body of [undefined, '{', '{"extra":true}', 'x'.repeat(257)]) {
      expect((await documentWorker(invocation('document', body))).status).toBe(400)
    }
    environment.AI_MOCK_MODE = 'false'
    const denied = await documentWorker(invocation('document', '{}'))
    expect(await denied.json()).toEqual({ outcome: 'missing_provider_credentials' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('settles a mock extraction with matching storage metadata and an attempt fence', async () => {
    const fetch = fixtureTransport({
      '/rest/v1/rpc/claim_document_job': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({ lease_seconds: 100, target_document: doc })
        return Response.json([claimed])
      },
      '/rest/v1/documents': (url) => {
        expect(url.searchParams.get('storage_state')).toBe('eq.ready')
        return Response.json([metadata])
      },
      [`/storage/v1/object/patient-documents/${path}`]: () => new Response(COMPLETE_INTAKE),
      '/rest/v1/rpc/settle_document_extraction': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          target_job: job,
          claim_attempt: 2,
          outcome: 'success',
          extraction: { provider: 'mock', inputTokens: null, outputTokens: null, cost: null },
        })
        return Response.json(true)
      },
    })
    vi.stubGlobal('fetch', fetch)
    const result = await documentWorker(invocation('document', JSON.stringify({ documentId: doc })))
    expect(await result.json()).toEqual({ outcome: 'review_required' })
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it.each([
    ['missing', 404, 'permanent', 'unreadable_document', true],
    ['unavailable', 503, 'temporary', 'storage_unavailable', false],
  ] as const)(
    'handles a %s object without recording an extraction',
    async (_name, status, outcome, failure, settled) => {
      vi.stubGlobal(
        'fetch',
        fixtureTransport({
          '/rest/v1/rpc/claim_document_job': () => Response.json([claimed]),
          '/rest/v1/documents': () => Response.json([metadata]),
          [`/storage/v1/object/patient-documents/${path}`]: () =>
            Response.json({ statusCode: String(status) }, { status }),
          '/rest/v1/rpc/settle_document_extraction': (_url, init) => {
            expect(JSON.parse(String(init?.body))).toEqual({
              target_job: job,
              claim_attempt: 2,
              outcome,
              failure,
            })
            return Response.json(settled)
          },
        }),
      )
      const result = await documentWorker(invocation('document', '{}'))
      expect(await result.json()).toEqual({ outcome: settled ? failure : 'lease_lost' })
    },
  )
})

describe('notification worker and dispatch', () => {
  it('rejects missing authorization and explicit hosted mode before contacting the database', async () => {
    const fetch = fixtureTransport({})
    vi.stubGlobal('fetch', fetch)
    expect((await notificationWorker(new Request(fixtureSupabaseUrl))).status).toBe(405)
    expect((await notificationWorker(invocation('notification', undefined, 'wrong'))).status).toBe(
      401,
    )
    environment.DENO_DEPLOYMENT_ID = 'synthetic-deployment'
    delete environment.NOTIFICATION_PROVIDER
    const response = await notificationWorker(invocation('notification'))
    expect(await response.json()).toEqual({ outcome: 'invalid_configuration' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('settles mock delivery using the prepared recipient and claim token', async () => {
    const fetch = fixtureTransport({
      '/rest/v1/rpc/claim_notification_jobs': () => Response.json([notificationClaim]),
      '/rest/v1/rpc/begin_notification_send': () => Response.json({ outcome: 'send', payload }),
      '/rest/v1/rpc/settle_notification_job': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          target_job: job,
          claim_id: doc,
          send_outcome: 'accepted',
          message_id: `mock-${job}`,
        })
        return Response.json('accepted')
      },
    })
    vi.stubGlobal('fetch', fetch)
    const response = await notificationWorker(
      invocation('notification', '{"recipient":"different@example.invalid"}'),
    )
    expect(await response.json()).toMatchObject({ provider: 'mock', claimed: 1, accepted: 1 })
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(console.info).not.toHaveBeenCalledWith(
      expect.objectContaining({ recipient: expect.anything() }),
    )
  })

  it('classifies a transport rejection as uncertain without retrying the send', async () => {
    const { client } = fixtureClient({
      '/rest/v1/rpc/claim_notification_jobs': () => Response.json([notificationClaim]),
      '/rest/v1/rpc/begin_notification_send': () => Response.json({ outcome: 'send', payload }),
      '/rest/v1/rpc/settle_notification_job': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({ send_outcome: 'uncertain' })
        return Response.json('uncertain')
      },
    })
    const send = vi.fn().mockRejectedValue(new Error('Synthetic transport failure'))
    await expect(dispatchNotifications(client, send, settings)).resolves.toMatchObject({
      uncertain: 1,
    })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('skips cancelled, invalid and deadline-exhausted sends', async () => {
    const send = vi.fn()
    for (const [prepared, result] of [
      [{ outcome: 'cancelled' }, { cancelled: 1 }],
      [{ outcome: 'send', payload: { ...payload, clinicId: 'invalid' } }, { failed: 1 }],
      [null, { unsettled: 1 }],
    ] as const) {
      const { client } = fixtureClient({
        '/rest/v1/rpc/claim_notification_jobs': () => Response.json([notificationClaim]),
        '/rest/v1/rpc/begin_notification_send': () => Response.json(prepared),
        '/rest/v1/rpc/settle_notification_job': () => Response.json('failed'),
      })
      await expect(dispatchNotifications(client, send, settings)).resolves.toMatchObject(result)
    }
    const { client, fetch } = fixtureClient({
      '/rest/v1/rpc/claim_notification_jobs': () => Response.json([notificationClaim]),
    })
    await expect(
      dispatchNotifications(client, send, { ...settings, deadline: performance.now() }),
    ).resolves.toMatchObject({ unsettled: 1 })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('document mock leases and recovery', () => {
  it('leaves a crashed claim active and does not acknowledge a stale settlement', async () => {
    const { client, fetch } = fixtureClient({
      '/rest/v1/rpc/claim_document_job': () => Response.json([claimed]),
      [`/storage/v1/object/info/patient-documents/${path}`]: () => Response.json({ id: doc }),
      '/rest/v1/rpc/finish_document_job': (_url, init) => {
        expect(JSON.parse(String(init?.body))).toEqual({
          target_job: job,
          claim_attempt: 2,
          outcome: 'success',
          base_retry_seconds: 15,
        })
        return Response.json(false)
      },
    })
    const options = { leaseSeconds: 30, retrySeconds: 15, documentId: doc }
    await expect(processMockDocument(client, { ...options, outcome: 'crash' })).resolves.toBe(
      'lease_left_active',
    )
    expect(fetch).toHaveBeenCalledTimes(1)
    await expect(processMockDocument(client, { ...options, outcome: 'success' })).resolves.toBe(
      'lease_lost',
    )
  })

  it('purges a database reservation only after storage removal succeeds', async () => {
    let storageAvailable = true
    const { client, fetch } = fixtureClient({
      '/rest/v1/rpc/document_cleanup_batch': () =>
        Response.json([{ document_id: doc, object_path: path }]),
      '/storage/v1/object/patient-documents': () =>
        storageAvailable ? Response.json([]) : databaseFailure('storage_unavailable'),
      '/rest/v1/rpc/purge_deleted_document': () => Response.json(null),
    })
    await expect(recoverDocumentObjects(client, doc)).resolves.toEqual({ removed: 1, pending: 0 })
    storageAvailable = false
    fetch.mockClear()
    await expect(recoverDocumentObjects(client, doc)).resolves.toEqual({ removed: 0, pending: 1 })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
