import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { matchesDocumentFormat } from '../../server/utils/document-file'
import { documentUploadTargetAllowed } from '../../server/utils/document-config'
import {
  DOCUMENT_MAX_BYTES,
  documentListSchema,
  documentMimeSchema,
  documentUploadHeaderSchema,
} from '../../shared/document.schema'
import { DOCUMENT_FIXTURES } from '../support/document-fixtures'

const key = randomUUID()

describe('document uploads', () => {
  it('enables uploads only for local requests to loopback Supabase with a private key', () => {
    expect(documentUploadTargetAllowed('http://127.0.0.1:54321', '127.0.0.1', true)).toBe(true)
    expect(
      documentUploadTargetAllowed('http://127.0.0.1:54321', 'demo.example.invalid', true),
    ).toBe(false)
    expect(documentUploadTargetAllowed('https://demo.supabase.co', '127.0.0.1', true)).toBe(false)
    expect(documentUploadTargetAllowed('http://127.0.0.1:54321', 'localhost', false)).toBe(false)
  })
  it.each(DOCUMENT_FIXTURES)(
    'accepts the synthetic $name fixture',
    ({ name, mimeType, buffer }) => {
      const mime = documentMimeSchema.parse(mimeType)
      expect(
        documentUploadHeaderSchema.parse({ key, filename: name, mime, size: buffer.length }).mime,
      ).toBe(mime)
      expect(matchesDocumentFormat(buffer, mime)).toBe(true)
    },
  )

  it.each([
    '../file.txt',
    'x\\file.txt',
    'x/file.txt',
    'x\n.txt',
    'file..txt',
    'file.exe',
    'a'.repeat(117) + '.txt',
  ])('rejects an unsafe or unsupported filename %j', (filename) => {
    expect(
      documentUploadHeaderSchema.safeParse({ key, filename, mime: 'text/plain', size: 5 }).success,
    ).toBe(false)
  })

  it.each([0, DOCUMENT_MAX_BYTES + 1])('rejects invalid size %d', (size) => {
    expect(
      documentUploadHeaderSchema.safeParse({ key, filename: 'file.txt', mime: 'text/plain', size })
        .success,
    ).toBe(false)
  })

  it.each(['application/pdf', 'image/jpeg', 'image/png'] as const)(
    'rejects mismatched %s signatures',
    (mime) => {
      expect(matchesDocumentFormat(Buffer.from('fictional text'), mime)).toBe(false)
    },
  )

  it.each([
    Buffer.from([0x7f, 0x45, 0x4c, 0x46]),
    Buffer.from([0xc3, 0x28]),
    Buffer.from(' \t\n'),
    Buffer.from('#!/bin/sh\n'),
  ])('rejects binary, invalid UTF-8, empty text and executable-script text %j', (bytes) =>
    expect(matchesDocumentFormat(bytes, 'text/plain')).toBe(false),
  )

  it('rejects caller-provided ownership and unexpected query fields', () => {
    expect(
      documentListSchema.safeParse({ clinicId: key, patientId: key, path: 'sample.txt' }).success,
    ).toBe(false)
  })
})
