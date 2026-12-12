import { getRequestURL, type H3Event } from 'h3'
import type { z } from 'zod'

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
  if (!Number.isInteger(length) || length < 1 || length > maxBytes) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request body.' })
  }
  if (!getHeader(event, 'content-type')?.startsWith('application/json')) {
    throw createError({ statusCode: 415, statusMessage: 'Send a JSON request.' })
  }
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Check the information you entered.' })
  }
  return parsed.data
}
