import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { z } from 'zod'
import type { AIConfig } from './ai-config.ts'
import type { DocumentInput } from './ai-provider.ts'
import { matchesDocumentFormat } from './document-signature.ts'

const extensions = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'text/plain': 'txt',
}
const metadataSchema = z.object({
  id: z.uuid(),
  clinic_id: z.uuid(),
  patient_id: z.uuid(),
  size_bytes: z.number().int().positive(),
  storage_path: z.string(),
  content_type: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'text/plain']),
  content_sha256: z.string().regex(/^[0-9a-f]{64}$/),
})

export class DocumentInputError extends Error {
  constructor(readonly code: 'unsupported_document' | 'document_limit' | 'unreadable_document') {
    super(code)
  }
}

function jpegDimensions(bytes: Buffer) {
  // Only interpret marker segments before the compressed scan.
  for (let index = 2; index + 3 < bytes.length;) {
    if (bytes[index++] !== 0xff) break
    while (bytes[index] === 0xff) index++
    const marker = bytes[index++]
    if (marker === undefined || marker === 0xda || index + 2 > bytes.length) break
    const length = bytes.readUInt16BE(index)
    if (length < 2 || index + length > bytes.length) break
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 8) {
      return [bytes.readUInt16BE(index + 5), bytes.readUInt16BE(index + 3)]
    }
    index += length
  }
  return []
}

export function validateDocumentMetadata(input: unknown, claimPath: string, config: AIConfig) {
  const metadata = metadataSchema.safeParse(input)
  if (!metadata.success) throw new DocumentInputError('unsupported_document')
  const doc = metadata.data
  const prefix = [doc.clinic_id, doc.patient_id, doc.id].join('/')
  if (
    doc.storage_path !== claimPath ||
    doc.storage_path !== prefix + '.' + extensions[doc.content_type]
  ) {
    throw new DocumentInputError('unreadable_document')
  }
  if (doc.size_bytes > config.AI_MAX_DOCUMENT_BYTES) throw new DocumentInputError('document_limit')
  return doc
}

export async function prepareDocument(
  blob: Blob,
  metadata: z.output<typeof metadataSchema>,
  config: AIConfig,
): Promise<DocumentInput> {
  if (blob.size > config.AI_MAX_DOCUMENT_BYTES) throw new DocumentInputError('document_limit')
  if (blob.size !== metadata.size_bytes || blob.type.split(';')[0] !== metadata.content_type) {
    throw new DocumentInputError('unreadable_document')
  }
  const bytes = Buffer.from(await blob.arrayBuffer())
  const mime = metadata.content_type
  if (
    !matchesDocumentFormat(bytes, mime) ||
    createHash('sha256').update(bytes).digest('hex') !== metadata.content_sha256
  ) {
    throw new DocumentInputError('unreadable_document')
  }
  if (mime === 'text/plain') {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (bytes.length > config.AI_MAX_INPUT_TOKENS * 4)
      throw new DocumentInputError('document_limit')
    return { kind: 'text', text }
  }
  let pages = 1
  if (mime === 'application/pdf') {
    try {
      const pdf = await PDFDocument.load(bytes, {
        throwOnInvalidObject: true,
        updateMetadata: false,
      })
      pages = pdf.getPageCount()
    } catch {
      throw new DocumentInputError('unreadable_document')
    }
  } else {
    const [width, height] =
      mime === 'image/png'
        ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
        : jpegDimensions(bytes)
    if (!width || !height) throw new DocumentInputError('unreadable_document')
    if (width > 4000 || height > 4000) throw new DocumentInputError('document_limit')
  }
  if (!pages) throw new DocumentInputError('unreadable_document')
  if (pages > config.AI_MAX_DOCUMENT_PAGES) throw new DocumentInputError('document_limit')
  return { kind: 'visual', mime, pages, base64: bytes.toString('base64') }
}
