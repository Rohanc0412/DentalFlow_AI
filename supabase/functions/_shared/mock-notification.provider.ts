import { z } from 'zod'
import { uncertainSend, type NotificationSender } from './notification-email.ts'

export const mockNotificationMode = z.enum(['accepted', 'temporary', 'permanent', 'timeout'])

export function mockNotificationSender(
  allowlist: ReadonlySet<string>,
  mode: z.infer<typeof mockNotificationMode>,
): NotificationSender {
  // Preserve the asynchronous sender interface used by the dispatcher.
  // deno-lint-ignore require-await
  return async (payload) => {
    if (!allowlist.has(payload.recipient.toLowerCase())) {
      return { outcome: 'failed', code: 'recipient_not_allowed' }
    }
    switch (mode) {
      case 'temporary':
        return { outcome: 'retry', code: 'provider_throttled' }
      case 'permanent':
        return { outcome: 'failed', code: 'provider_rejected' }
      case 'timeout':
        return uncertainSend
      case 'accepted':
        return { outcome: 'accepted', messageId: 'mock-' + payload.jobId }
    }
  }
}
