import { SESv2Client } from '@aws-sdk/client-sesv2'
import { z } from 'zod'
import {
  notificationPayloadSchema,
  recipientAllowlist,
  uncertainSend,
  type NotificationSender,
} from '../../supabase/functions/_shared/notification-email.ts'
import { createSesSender } from './ses-email.provider.ts'

const configSchema = z.object({
  NOTIFICATION_FROM: z.email().max(254),
  NOTIFICATION_PORTAL_ORIGIN: z.url({ protocol: /^https$/ }).refine((value) => {
    const url = new URL(value)
    return value === url.origin
  }),
  NOTIFICATION_SES_TIMEOUT_MS: z.coerce.number().int().min(500).max(8_000).default(4_000),
  AWS_REGION: z.string().regex(/^[a-z]{2}(?:-[a-z0-9]+)+-[0-9]+$/),
})

type InvocationContext = { awsRequestId: string; getRemainingTimeInMillis(): number }

export function createNotificationHandler(
  env: Record<string, string | undefined>,
  senderFactory: (config: z.infer<typeof configSchema>) => NotificationSender,
  log: (event: Record<string, string | number>) => void = console.info,
) {
  return async (event: unknown, context: InvocationContext) => {
    const parsed = notificationPayloadSchema.safeParse(event)
    if (!parsed.success) return { outcome: 'failed', code: 'invalid_payload' } as const

    const allowlist = recipientAllowlist(env.NOTIFICATION_RECIPIENTS)
    const config = configSchema.safeParse(env)
    if (!config.success || !allowlist) {
      log({ invocationId: context.awsRequestId, outcome: 'invalid_configuration' })
      return { outcome: 'failed', code: 'provider_rejected' } as const
    }
    if (!allowlist.has(parsed.data.recipient.toLowerCase())) {
      return { outcome: 'failed', code: 'recipient_not_allowed' } as const
    }
    if (context.getRemainingTimeInMillis() <= config.data.NOTIFICATION_SES_TIMEOUT_MS + 1_000) {
      return { outcome: 'retry', code: 'invoke_unavailable' } as const
    }

    const start = performance.now()
    const result = await senderFactory(config.data)(parsed.data).catch(() => uncertainSend)
    log({
      invocationId: context.awsRequestId,
      jobId: parsed.data.jobId,
      eventType: parsed.data.eventType,
      durationMs: Math.round(performance.now() - start),
      outcome: result.outcome,
      ...(result.outcome === 'accepted' ? { messageId: result.messageId } : { code: result.code }),
    })
    return result
  }
}

const ses = new SESv2Client({ maxAttempts: 1 })
export const handler = createNotificationHandler(process.env, (config) =>
  createSesSender(
    {
      from: config.NOTIFICATION_FROM,
      portalOrigin: config.NOTIFICATION_PORTAL_ORIGIN,
      timeoutMs: config.NOTIFICATION_SES_TIMEOUT_MS,
    },
    ses,
  ),
)
