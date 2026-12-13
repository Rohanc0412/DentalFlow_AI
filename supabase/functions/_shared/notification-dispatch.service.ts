import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../../types/database.types.ts'
import {
  notificationPayloadSchema,
  uncertainSend,
  type NotificationResult,
  type NotificationSender,
} from './notification-email.ts'

export async function dispatchNotifications(
  client: SupabaseClient<Database>,
  send: NotificationSender,
  settings: { batchSize: number; paceSends: boolean; invocationId: string; deadline: number },
) {
  const summary = {
    claimed: 0,
    accepted: 0,
    pending: 0,
    failed: 0,
    uncertain: 0,
    cancelled: 0,
    unsettled: 0,
  }
  const claimed = await client.rpc('claim_notification_jobs', { batch_size: settings.batchSize })
  if (claimed.error) return null
  summary.claimed = claimed.data.length

  for (const job of claimed.data) {
    if (performance.now() + 17_500 >= settings.deadline) {
      summary.unsettled += 1
      continue
    }
    const claim = { target_job: job.job_id, claim_id: job.claim_id }
    try {
      const prepared = await client.rpc('begin_notification_send', claim)
      const operation = prepared.data
      if (
        prepared.error ||
        !operation ||
        typeof operation !== 'object' ||
        Array.isArray(operation)
      ) {
        summary.unsettled += 1
        continue
      }
      if (operation.outcome === 'cancelled' || operation.outcome === 'failed') {
        summary[operation.outcome] += 1
        continue
      }
      const payload = notificationPayloadSchema.safeParse(operation.payload)
      const result: NotificationResult =
        operation.outcome === 'send' && payload.success
          ? await send(payload.data).catch(() => uncertainSend)
          : { outcome: 'failed', code: 'invalid_payload' }

      const settled = await client.rpc('settle_notification_job', {
        ...claim,
        send_outcome: result.outcome,
        ...(result.outcome === 'accepted'
          ? { message_id: result.messageId }
          : { failure_code: result.code }),
      })
      const status = settled.error || !settled.data ? 'unsettled' : settled.data
      summary[status === 'delivered' || status === 'processing' ? 'unsettled' : status] += 1
      console.info({
        invocationId: settings.invocationId,
        jobId: job.job_id,
        eventType: job.event_type,
        status,
        ...(result.outcome === 'accepted'
          ? { messageId: result.messageId }
          : { code: result.code }),
      })

      // SES sandbox allows one recipient per second. The Lambda also has reserved concurrency 1.
      if (settings.paceSends) await new Promise((resolve) => setTimeout(resolve, 1_050))
    } catch {
      // A failed settlement is recovered from the durable lease and send boundary.
      summary.unsettled += 1
    }
  }
  return summary
}
