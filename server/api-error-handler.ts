import { randomUUID } from 'node:crypto'
import { STATUS_CODES } from 'node:http'
import { getRequestURL, getResponseHeader, send, setResponseHeaders, setResponseStatus } from 'h3'
import { defineNitroErrorHandler } from 'nitropack/runtime'
import { z } from 'zod'
import { intakeDraftSchema } from '~/shared/intake.schema'

const intakeValidation = z.strictObject({
  fields: z.partialRecord(
    z.enum([...intakeDraftSchema.keyof().options, 'form']),
    z.string().max(160),
  ),
})

export default defineNitroErrorHandler(async (error, event) => {
  if (event.handled) return

  const pathname = getRequestURL(event).pathname.toLowerCase()
  const isApi = pathname === '/api' || pathname.startsWith('/api/')
  const requested = error.statusCode
  const statusCode = requested >= 400 && requested < 600 ? requested : 500
  if (!isApi && (import.meta.dev || statusCode < 500)) return

  const requestId = String(getResponseHeader(event, 'X-Request-Id') ?? randomUUID())
  const expectedMessage = error.statusMessage
  const statusMessage =
    statusCode < 500 && expectedMessage && /^[\w .,'!?:()-]{1,150}$/.test(expectedMessage)
      ? expectedMessage
      : (STATUS_CODES[statusCode] ?? 'Request failed')
  const validation = statusCode === 400 ? intakeValidation.safeParse(error.data) : null

  if (statusCode >= 500) {
    console.error({ event: 'request_failed', requestId, statusCode, method: event.method })
  }
  setResponseStatus(event, statusCode, statusMessage)
  if (!isApi) {
    setResponseHeaders(event, {
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      'Content-Type': 'text/html; charset=utf-8',
      'X-Request-Id': requestId,
    })
    return send(
      event,
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>DentalFlow AI</title>' +
        '<main><h1>DentalFlow AI is temporarily unavailable</h1>' +
        '<p>Try again shortly.</p><a href="/">Return to the start page</a></main></html>',
    )
  }
  setResponseHeaders(event, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Request-Id': requestId,
  })
  return send(
    event,
    JSON.stringify({
      error: true,
      statusCode,
      statusMessage,
      requestId,
      data: validation?.success ? validation.data : undefined,
    }),
  )
})
