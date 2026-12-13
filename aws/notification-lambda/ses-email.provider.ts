import { SendEmailCommand, type SESv2Client } from '@aws-sdk/client-sesv2'
import {
  notificationResultSchema,
  uncertainSend,
  type NotificationSender,
} from '../../supabase/functions/_shared/notification-email.ts'
import { renderNotification } from './notification-template.ts'

export function createSesSender(
  config: { from: string; portalOrigin: string; timeoutMs: number },
  client: Pick<SESv2Client, 'send'>,
): NotificationSender {
  return async (payload) => {
    const { subject, html, text } = renderNotification(payload, config.portalOrigin)
    try {
      const response = await client.send(
        new SendEmailCommand({
          FromEmailAddress: config.from,
          Destination: { ToAddresses: [payload.recipient] },
          Content: {
            Simple: {
              Subject: { Data: subject, Charset: 'UTF-8' },
              Body: {
                Html: { Data: html, Charset: 'UTF-8' },
                Text: { Data: text, Charset: 'UTF-8' },
              },
            },
          },
        }),
        { abortSignal: AbortSignal.timeout(config.timeoutMs) },
      )
      const result = notificationResultSchema.safeParse({
        outcome: 'accepted',
        messageId: response.MessageId,
      })
      return result.success ? result.data : uncertainSend
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata
        ?.httpStatusCode
      if (status === 429) return { outcome: 'retry', code: 'provider_throttled' }
      // A definitive SES rejection can be classified. Transport failures and 5xx leave the
      // outcome ambiguous because the request may already have reached SES.
      if (status === 400 || status === 403 || status === 404) {
        return { outcome: 'failed', code: 'provider_rejected' }
      }
      return uncertainSend
    }
  }
}
