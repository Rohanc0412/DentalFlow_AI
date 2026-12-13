import { describe, expect, it, vi } from 'vitest'
import { createNotificationHandler } from '../../aws/notification-lambda/index'
import { renderNotification } from '../../aws/notification-lambda/notification-template'
import { createSesSender } from '../../aws/notification-lambda/ses-email.provider'
import { mockNotificationSender } from '../../supabase/functions/_shared/mock-notification.provider'
import {
  notificationEventSchema,
  type NotificationPayload,
} from '../../supabase/functions/_shared/notification-email'

const payload: NotificationPayload = {
  jobId: '70000000-0000-4000-8000-000000000001',
  eventType: 'booking_confirmation',
  recipient: 'patient.a@example.invalid',
  clinicName: 'Fictional <Harbor> & "Dental"',
  clinicId: '10000000-0000-4000-8000-000000000001',
  timeZone: 'America/New_York',
  startsAt: '2030-03-12T13:00:00+00:00',
}
const portalOrigin = 'https://dentalflow.example.invalid'
const env = {
  AWS_REGION: 'us-east-1',
  NOTIFICATION_FROM: 'sender@example.invalid',
  NOTIFICATION_RECIPIENTS: payload.recipient,
  NOTIFICATION_PORTAL_ORIGIN: portalOrigin,
}
const context = { awsRequestId: 'notification-test', getRemainingTimeInMillis: () => 8_000 }

describe('notification Lambda', () => {
  it('rejects arbitrary fields, invalid timezones and recipients outside the allowlist before SES', async () => {
    const factory = vi.fn()
    const handle = createNotificationHandler(env, factory)
    await expect(handle({ ...payload, html: 'arbitrary content' }, context)).resolves.toEqual({
      outcome: 'failed',
      code: 'invalid_payload',
    })
    await expect(handle({ ...payload, timeZone: 'GMT-66' }, context)).resolves.toMatchObject({
      code: 'invalid_payload',
    })
    await expect(
      handle({ ...payload, recipient: 'other@example.invalid' }, context),
    ).resolves.toEqual({
      outcome: 'failed',
      code: 'recipient_not_allowed',
    })
    expect(factory).not.toHaveBeenCalled()
  })

  it('fails closed on invalid configuration and avoids SES when time is insufficient', async () => {
    const factory = vi.fn()
    const logger = vi.fn()
    const invalid = createNotificationHandler(
      { ...env, NOTIFICATION_PORTAL_ORIGIN: 'http://local' },
      factory,
      logger,
    )
    await expect(invalid(payload, context)).resolves.toMatchObject({ outcome: 'failed' })
    const configured = createNotificationHandler(env, factory, logger)
    await expect(
      configured(payload, { ...context, getRemainingTimeInMillis: () => 4_999 }),
    ).resolves.toMatchObject({ outcome: 'retry' })
    expect(factory).not.toHaveBeenCalled()
    expect(logger).toHaveBeenCalledWith({
      invocationId: 'notification-test',
      outcome: 'invalid_configuration',
    })
  })

  it('passes only safe acceptance metadata to logs and callers', async () => {
    const send = vi.fn().mockResolvedValue({ outcome: 'accepted', messageId: 'ses-fake-id' })
    const logger = vi.fn()
    const handle = createNotificationHandler(env, () => send, logger)
    await expect(handle(payload, context)).resolves.toMatchObject({ messageId: 'ses-fake-id' })
    expect(logger).toHaveBeenCalledWith({
      invocationId: context.awsRequestId,
      jobId: payload.jobId,
      eventType: payload.eventType,
      durationMs: expect.any(Number),
      outcome: 'accepted',
      messageId: 'ses-fake-id',
    })
  })
})

describe('notification templates and providers', () => {
  it.each(notificationEventSchema.options)(
    'renders an escaped, clinic-local %s template',
    (eventType) => {
      const template = renderNotification({ ...payload, eventType }, portalOrigin)
      const path = eventType === 'intake_reminder' ? '/patient/intake' : '/patient/appointments'
      expect(template.text).toContain('9:00:00 AM EDT')
      expect(template.text).toContain(portalOrigin + path + '?clinic=' + payload.clinicId)
      expect(template.subject).toMatch(/^\[DentalFlow AI demo\]/)
      expect(template.html).toContain('Fictional &lt;Harbor&gt; &amp; &quot;Dental&quot;')
      expect(template.html).not.toContain('<Harbor>')
      expect(template.html).not.toMatch(/history|allerg|medication|<img|example\.invalid.*@/i)
      expect(template.text).toContain('Fictional DentalFlow AI demonstration.')
    },
  )

  it('sends only the approved SESv2 envelope and two template formats', async () => {
    const send = vi.fn().mockResolvedValue({ MessageId: 'ses-message' })
    const sender = createSesSender(
      { from: env.NOTIFICATION_FROM, portalOrigin, timeoutMs: 500 },
      { send },
    )
    await expect(sender(payload)).resolves.toEqual({
      outcome: 'accepted',
      messageId: 'ses-message',
    })
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          FromEmailAddress: env.NOTIFICATION_FROM,
          Destination: { ToAddresses: [payload.recipient] },
          Content: {
            Simple: {
              Subject: { Data: expect.any(String), Charset: 'UTF-8' },
              Body: {
                Html: { Data: expect.any(String), Charset: 'UTF-8' },
                Text: { Data: expect.any(String), Charset: 'UTF-8' },
              },
            },
          },
        },
      }),
      { abortSignal: expect.any(AbortSignal) },
    )
  })

  it.each([
    [429, 'retry', 'provider_throttled'],
    [400, 'failed', 'provider_rejected'],
    [403, 'failed', 'provider_rejected'],
    [503, 'uncertain', 'uncertain_send'],
    [undefined, 'uncertain', 'uncertain_send'],
  ])('normalizes SES status %s to %s', async (status, outcome, code) => {
    const send = vi
      .fn()
      .mockRejectedValue({ $metadata: { httpStatusCode: status }, message: payload.recipient })
    const sender = createSesSender(
      { from: env.NOTIFICATION_FROM, portalOrigin, timeoutMs: 500 },
      { send },
    )
    await expect(sender(payload)).resolves.toEqual({ outcome, code })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['accepted', { outcome: 'accepted', messageId: 'mock-' + payload.jobId }],
    ['temporary', { outcome: 'retry', code: 'provider_throttled' }],
    ['permanent', { outcome: 'failed', code: 'provider_rejected' }],
    ['timeout', { outcome: 'uncertain', code: 'uncertain_send' }],
  ] as const)('simulates %s without an AWS client', async (mode, expected) => {
    const sender = mockNotificationSender(new Set([payload.recipient]), mode)
    await expect(sender(payload)).resolves.toEqual(expected)
  })
})
