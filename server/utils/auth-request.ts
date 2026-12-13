import { createError, getHeader, getRequestURL, setResponseHeader, type H3Event } from 'h3'
import type { z } from 'zod'
import { readRequestBytes } from './request-bytes'

const BODY_READ_TIMEOUT_MS = 10_000

export function checkAuthWriteOrigin(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (getHeader(event, 'origin') !== getRequestURL(event).origin) {
    throw createError({ statusCode: 403, statusMessage: 'Request origin is not allowed.' })
  }
}

export async function readAuthBody<Output>(
  event: H3Event,
  schema: z.ZodType<Output>,
  maxBytes = 4096,
) {
  const length = Number(getHeader(event, 'content-length'))
  if (!Number.isSafeInteger(length) || length < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request body.' })
  }
  if (length > maxBytes) {
    throw createError({ statusCode: 413, statusMessage: 'The request body is too large.' })
  }
  const contentType = getHeader(event, 'content-type')?.split(';', 1)[0]?.trim().toLowerCase()
  const encoding = getHeader(event, 'content-encoding')
  if (contentType !== 'application/json' || (encoding && encoding !== 'identity')) {
    throw createError({ statusCode: 415, statusMessage: 'Send a JSON request.' })
  }

  const bytes = await readRequestBytes(event, length, BODY_READ_TIMEOUT_MS)
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request body.' })
  }
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Check the information you entered.' })
  }
  return parsed.data
}
