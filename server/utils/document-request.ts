import { Buffer } from 'node:buffer'
import { getRequestWebStream, type H3Event } from 'h3'
import type { z } from 'zod'
import {
  DOCUMENT_MAX_BYTES,
  documentIdSchema,
  documentUploadHeaderSchema,
} from '~/shared/document.schema'
import type { ClinicRole } from '~/shared/auth.schema'
import { matchesDocumentFormat } from './document-file'

const MAX_ACTIVE_UPLOADS = 4
const REQUEST_WINDOW_MS = 60_000
const REQUEST_LIMIT = 120
const MAX_TRACKED_SESSIONS = 4_000
const requests = new Map<string, number>()
let windowEnd = 0
let activeUploads = 0

export function parseDocumentInput<Output>(input: unknown, schema: z.ZodType<Output>) {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'Check the document request.' })
  }
  return result.data
}

export function documentId(event: H3Event) {
  return parseDocumentInput(getRouterParams(event), documentIdSchema).id
}

export async function requireDocumentRole(event: H3Event, clinicId: string, roles?: ClinicRole[]) {
  const session = await requireClinicRole(event, clinicId, roles)
  const now = Date.now()
  if (now >= windowEnd) {
    requests.clear()
    windowEnd = now + REQUEST_WINDOW_MS
  }
  const count = requests.get(session.user.id)
  if (
    (count ?? 0) >= REQUEST_LIMIT ||
    (count === undefined && requests.size >= MAX_TRACKED_SESSIONS)
  ) {
    setResponseHeader(event, 'Retry-After', Math.ceil((windowEnd - now) / 1000))
    throw createError({
      statusCode: 429,
      statusMessage: 'Too many document requests. Try again shortly.',
    })
  }
  requests.set(session.user.id, (count ?? 0) + 1)
  return session
}

function readFilename(event: H3Event) {
  const header = getHeader(event, 'x-document-filename') ?? ''
  if (header.length > 360) return ''
  try {
    return decodeURIComponent(header)
  } catch {
    return ''
  }
}

export async function withDocumentUpload<Output>(operation: () => Promise<Output>) {
  if (activeUploads >= MAX_ACTIVE_UPLOADS) {
    throw createError({ statusCode: 429, statusMessage: 'Uploads are busy. Try again shortly.' })
  }
  activeUploads++
  try {
    return await operation()
  } finally {
    activeUploads--
  }
}

export async function readDocumentUpload(event: H3Event) {
  const size = Number(getHeader(event, 'content-length'))
  if (size > DOCUMENT_MAX_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Choose a file of 10 MiB or less.' })
  }
  if (size === 0) {
    throw createError({ statusCode: 400, statusMessage: 'The selected file is empty.' })
  }
  const contentEncoding = getHeader(event, 'content-encoding')
  const result = documentUploadHeaderSchema.safeParse({
    filename: readFilename(event),
    mime: getHeader(event, 'content-type'),
    key: getHeader(event, 'idempotency-key'),
    size,
  })
  if (!result.success || (contentEncoding && contentEncoding !== 'identity')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Choose a supported file with a safe filename.',
    })
  }

  const reader = getRequestWebStream(event)?.getReader()
  if (!reader) throw createError({ statusCode: 400, statusMessage: 'Send a document file.' })
  const bytes = Buffer.alloc(size)
  let offset = 0
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    void reader.cancel().catch(() => {})
  }, 15_000)
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (offset + value.byteLength > size) {
        throw createError({ statusCode: 413, statusMessage: 'The file exceeds the declared size.' })
      }
      bytes.set(value, offset)
      offset += value.byteLength
    }
  } finally {
    clearTimeout(timer)
    if (offset !== size) void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  if (timedOut) throw createError({ statusCode: 408, statusMessage: 'The upload took too long.' })
  if (offset !== size || !matchesDocumentFormat(bytes, result.data.mime)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'The file contents do not match the selected format.',
    })
  }
  return { header: result.data, bytes }
}
