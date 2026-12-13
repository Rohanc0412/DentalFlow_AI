import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '../../../types/database.types.ts'
import {
  mockNotificationMode,
  mockNotificationSender,
} from '../_shared/mock-notification.provider.ts'
import { dispatchNotifications } from '../_shared/notification-dispatch.service.ts'
import { recipientAllowlist } from '../_shared/notification-email.ts'
import { workerMode } from '../_shared/worker-mode.ts'

declare const Deno: {
  env: { get(name: string): string | undefined; toObject(): Record<string, string> }
  serve(handler: (request: Request) => Promise<Response>): void
}

const configSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  NOTIFICATION_PROVIDER: z.enum(['mock', 'ses']),
  NOTIFICATION_MOCK_OUTCOME: mockNotificationMode.default('accepted'),
  NOTIFICATION_BATCH_SIZE: z.coerce.number().int().min(1).max(3).default(3),
})
const awsConfigSchema = z.object({
  AWS_NOTIFICATION_REGION: z.string().regex(/^[a-z]{2}(?:-[a-z0-9]+)+-[0-9]+$/),
  AWS_NOTIFICATION_FUNCTION: z.string().regex(/^arn:aws:lambda:[a-z0-9-]+:\d{12}:function:[\w-]+$/),
  AWS_NOTIFICATION_ACCESS_KEY_ID: z.string().min(1),
  AWS_NOTIFICATION_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_NOTIFICATION_SESSION_TOKEN: z.string().min(1).optional(),
})

const encoder = new TextEncoder()
function authorized(request: Request) {
  const secret = Deno.env.get('NOTIFICATION_WORKER_SECRET') ?? ''
  const candidate = request.headers.get('x-notification-worker-secret') ?? ''
  if (secret.length < 32 || candidate.length !== secret.length) return false
  const supplied = encoder.encode(candidate)
  const expected = encoder.encode(secret)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

function respond(status: number, body: Record<string, string | number>) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

Deno.serve(async (request) => {
  const started = performance.now()
  if (request.method !== 'POST') return respond(405, { outcome: 'method_not_allowed' })
  if (!authorized(request)) return respond(401, { outcome: 'unauthorized' })
  // The trigger takes no arguments. The body never controls jobs, recipients, or mock behavior.
  void request.body?.cancel().catch(() => {})

  try {
    const env = Deno.env.toObject()
    const config = configSchema.safeParse({
      ...env,
      NOTIFICATION_PROVIDER: workerMode(env.NOTIFICATION_PROVIDER, env.DENO_DEPLOYMENT_ID, 'mock'),
    })
    if (!config.success) return respond(503, { outcome: 'invalid_configuration' })
    const settings = config.data
    const live = settings.NOTIFICATION_PROVIDER === 'ses'
    const allowlist = recipientAllowlist(Deno.env.get('NOTIFICATION_MOCK_RECIPIENTS'))
    const aws = awsConfigSchema.safeParse(env)
    if ((live && !aws.success) || (!live && !allowlist)) {
      return respond(503, { outcome: 'invalid_configuration' })
    }
    const sender =
      live && aws.success
        ? (await import('../_shared/lambda-notification.provider.ts')).lambdaNotificationSender({
            region: aws.data.AWS_NOTIFICATION_REGION,
            functionArn: aws.data.AWS_NOTIFICATION_FUNCTION,
            accessKeyId: aws.data.AWS_NOTIFICATION_ACCESS_KEY_ID,
            secretAccessKey: aws.data.AWS_NOTIFICATION_SECRET_ACCESS_KEY,
            sessionToken: aws.data.AWS_NOTIFICATION_SESSION_TOKEN,
          })
        : mockNotificationSender(allowlist ?? new Set(), settings.NOTIFICATION_MOCK_OUTCOME)

    const client = createClient<Database>(
      settings.SUPABASE_URL,
      settings.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: {
          fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(3_000) }),
        },
      },
    )
    const invocationId = crypto.randomUUID()
    const summary = await dispatchNotifications(client, sender, {
      invocationId,
      batchSize: settings.NOTIFICATION_BATCH_SIZE,
      paceSends: live,
      deadline: started + 60_000,
    })
    if (!summary) return respond(503, { outcome: 'worker_unavailable' })

    const response = {
      invocationId,
      provider: settings.NOTIFICATION_PROVIDER,
      durationMs: Math.round(performance.now() - started),
      ...summary,
    }
    console.info(response)
    return respond(200, response)
  } catch {
    return respond(503, { outcome: 'worker_unavailable' })
  }
})
