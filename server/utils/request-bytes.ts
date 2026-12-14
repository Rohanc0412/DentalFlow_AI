import { Buffer } from 'node:buffer'
import { IncomingMessage } from 'node:http'
import { Readable } from 'node:stream'
import { createError, getRequestWebStream, type H3Event } from 'h3'

export async function readRequestBytes(event: H3Event, size: number, timeoutMs: number) {
  // Use Node's backpressure-aware adapter so cancellation stops the source stream as well.
  const stream =
    event.web?.request?.body ??
    (event.node.req instanceof IncomingMessage
      ? Readable.toWeb(event.node.req)
      : getRequestWebStream(event))
  const reader = stream?.getReader()
  if (!reader) {
    throw createError({ statusCode: 400, statusMessage: 'Request body is required.' })
  }
  const bytes = Buffer.alloc(size)
  let offset = 0
  let complete = false
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    void reader.cancel().catch(() => {})
  }, timeoutMs)
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        complete = true
        break
      }
      if (!(value instanceof Uint8Array)) {
        throw createError({ statusCode: 400, statusMessage: 'Invalid request body.' })
      }
      if (offset + value.byteLength > size) {
        throw createError({ statusCode: 413, statusMessage: 'The request body is too large.' })
      }
      bytes.set(value, offset)
      offset += value.byteLength
    }
  } finally {
    clearTimeout(timer)
    if (!complete) void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  if (timedOut) {
    throw createError({ statusCode: 408, statusMessage: 'The request body took too long.' })
  }
  if (offset !== size) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request body.' })
  }
  return bytes
}
