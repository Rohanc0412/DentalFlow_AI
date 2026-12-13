import { z } from 'zod'

export const notificationEventSchema = z.enum([
  'booking_confirmation',
  'appointment_rescheduled',
  'appointment_cancelled',
  'appointment_reminder',
  'intake_reminder',
])

const timeZoneSchema = z
  .string()
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value })
      return true
    } catch {
      return false
    }
  })

export const notificationPayloadSchema = z.strictObject({
  jobId: z.uuid(),
  eventType: notificationEventSchema,
  recipient: z.email().max(254),
  clinicName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u),
  clinicId: z.uuid(),
  timeZone: timeZoneSchema,
  startsAt: z.iso.datetime({ offset: true }),
})

export const notificationResultSchema = z.discriminatedUnion('outcome', [
  z.strictObject({
    outcome: z.literal('accepted'),
    messageId: z.string().regex(/^[A-Za-z0-9._:-]{1,255}$/),
  }),
  z.strictObject({
    outcome: z.literal('retry'),
    code: z.enum(['provider_throttled', 'invoke_unavailable']),
  }),
  z.strictObject({
    outcome: z.literal('failed'),
    code: z.enum(['invalid_payload', 'recipient_not_allowed', 'provider_rejected']),
  }),
  z.strictObject({ outcome: z.literal('uncertain'), code: z.literal('uncertain_send') }),
])

export type NotificationPayload = z.infer<typeof notificationPayloadSchema>
export type NotificationResult = z.infer<typeof notificationResultSchema>
export type NotificationSender = (payload: NotificationPayload) => Promise<NotificationResult>

export const uncertainSend = { outcome: 'uncertain', code: 'uncertain_send' } as const

export function recipientAllowlist(value: string | undefined) {
  const recipients = z
    .array(z.email().max(254))
    .min(1)
    .max(20)
    .safeParse(value?.split(',').map((email) => email.trim().toLowerCase()))
  return recipients.success ? new Set(recipients.data) : null
}
