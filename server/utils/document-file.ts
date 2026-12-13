import { Buffer } from 'node:buffer'
import type { DocumentUploadHeader } from '~/shared/document.schema'

const PNG_HEADER = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const PNG_END = Buffer.from('0000000049454e44ae426082', 'hex')
const JPEG_HEADER = Buffer.from('ffd8ff', 'hex')
const JPEG_END = Buffer.from('ffd9', 'hex')

export function matchesDocumentFormat(bytes: Buffer, mime: DocumentUploadHeader['mime']) {
  switch (mime) {
    case 'application/pdf':
      return (
        /^%PDF-[12]\.[0-9](?:\r|\n)/.test(bytes.subarray(0, 10).toString('latin1')) &&
        /%%EOF[\t\r\n ]*$/.test(bytes.subarray(-1024).toString('latin1'))
      )
    case 'image/png':
      return (
        bytes.length >= 45 &&
        bytes.subarray(0, PNG_HEADER.length).equals(PNG_HEADER) &&
        bytes.subarray(-PNG_END.length).equals(PNG_END)
      )
    case 'image/jpeg':
      return (
        bytes.length >= 16 &&
        bytes.subarray(0, 3).equals(JPEG_HEADER) &&
        bytes.subarray(-2).equals(JPEG_END)
      )
    case 'text/plain':
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        // Reject binary controls while allowing tabs and line breaks in UTF-8 fixtures.
        if (!text.trim() || /^\s*#!/.test(text)) return false
        for (let index = 0; index < text.length; index++) {
          const code = text.charCodeAt(index)
          if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) return false
        }
        return true
      } catch {
        return false
      }
  }
}
