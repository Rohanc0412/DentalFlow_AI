import { createHash } from 'node:crypto'
import type { Buffer } from 'node:buffer'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { z } from 'zod'
import type { DocumentUploadHeader, documentListSchema } from '~/shared/document.schema'
import type { DocumentDetail, DocumentSummary } from '~/shared/document'
import type { Database } from '~/types/database.types'
import { escapeSchedulingSearch } from '../utils/scheduling-error'
import { PATIENT_DOCUMENT_BUCKET, removeDocumentObject } from './document-storage.service'

type DocumentClient = SupabaseClient<Database>
const SUMMARY_FIELDS =
  'id, original_filename, content_type, size_bytes, processing_status, created_at'
const DOCUMENT_PAGE_SIZE = 20
const DB_TIMEOUT_MS = 8_000

function documentError(code: string): never {
  switch (code) {
    case '22023':
      throw createError({ statusCode: 400, statusMessage: 'Check the document request.' })
    case '42501':
      throw createError({ statusCode: 403, statusMessage: 'Document access denied.' })
    case 'P0002':
      throw createError({ statusCode: 404, statusMessage: 'The document is unavailable.' })
    case '23505':
      throw createError({
        statusCode: 409,
        statusMessage: 'The document is busy or the requested change is unavailable.',
      })
    case '54000':
      throw createError({ statusCode: 429, statusMessage: 'The document limit has been reached.' })
    default:
      throw createError({
        statusCode: 503,
        statusMessage: 'Documents are temporarily unavailable.',
      })
  }
}

export async function uploadDocument(
  storage: DocumentClient,
  clinicId: string,
  actor: string,
  header: DocumentUploadHeader,
  bytes: Buffer,
) {
  const reservation = await storage
    .rpc('reserve_document_upload', {
      target_clinic: clinicId,
      actor,
      request_key: header.key,
      filename: header.filename,
      mime_type: header.mime,
      file_bytes: header.size,
      file_sha256: createHash('sha256').update(bytes).digest('hex'),
    })
    .single()
  if (reservation.error) documentError(reservation.error.code)
  const { document_id: id, object_path: path, already_uploaded: alreadyUploaded } = reservation.data
  if (alreadyUploaded) return { id, alreadyUploaded }

  // Keep the hidden reservation on ambiguous failures. Recovery can remove its exact object
  // without racing a successful finalize whose response was lost.
  const uploaded = await storage.storage.from(PATIENT_DOCUMENT_BUCKET).upload(path, bytes, {
    contentType: header.mime,
    cacheControl: '0',
    upsert: false,
  })
  if (uploaded.error) documentError('storage')
  const finalized = await storage.rpc('finalize_document_upload', { target_document: id, actor })
  if (finalized.error) documentError('finalize')
  return { id, alreadyUploaded }
}

export async function listDocuments(
  client: DocumentClient,
  input: z.infer<typeof documentListSchema>,
  staff: boolean,
) {
  const offset = (input.page - 1) * DOCUMENT_PAGE_SIZE
  const query = client
    .from('documents')
    .select(`${SUMMARY_FIELDS}, patients(name)`)
    .eq('clinic_id', input.clinicId)
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + DOCUMENT_PAGE_SIZE)
  if (input.status === 'awaiting_processing')
    query.in('processing_status', ['pending', 'processing'])
  else if (input.status) query.eq('processing_status', input.status)
  if (staff && input.search) {
    query.ilike('original_filename', `%${escapeSchedulingSearch(input.search)}%`)
  }
  const { data, error } = await query.abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (error) documentError(error.code)
  const documents: DocumentSummary[] = data
    .slice(0, DOCUMENT_PAGE_SIZE)
    .map(({ patients, ...doc }) => ({
      ...doc,
      patientName: staff ? (patients?.name ?? null) : null,
    }))
  return { documents, hasNextPage: data.length > DOCUMENT_PAGE_SIZE }
}

export async function getDocument(
  client: DocumentClient,
  clinicId: string,
  id: string,
  staff: boolean,
): Promise<DocumentDetail> {
  const { data, error } = await client
    .from('documents')
    .select(`${SUMMARY_FIELDS}, patients(name)`)
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
    .maybeSingle()
  if (error) documentError(error.code)
  if (!data) documentError('P0002')
  const { data: jobs, error: jobError } = await client
    .rpc('get_document_job', {
      target_clinic: clinicId,
      target_document: id,
    })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (jobError) documentError(jobError.code)
  const { patients, ...doc } = data
  return { ...doc, patientName: staff ? (patients?.name ?? null) : null, job: jobs[0] ?? null }
}

export async function signDocument(
  client: DocumentClient,
  storage: DocumentClient,
  clinicId: string,
  id: string,
  expiresIn: number,
  disposition: 'attachment' | 'inline',
) {
  const { data: path, error } = await client
    .rpc('authorize_document_download', {
      target_clinic: clinicId,
      target_document: id,
    })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (error) documentError(error.code)
  const bucket = storage.storage.from(PATIENT_DOCUMENT_BUCKET)
  const signed = await bucket.createSignedUrl(path, expiresIn, {
    download: disposition === 'attachment',
  })
  if (signed.error) {
    const code = 'statusCode' in signed.error ? signed.error.statusCode : undefined
    documentError(code === '404' || code === 'NoSuchKey' ? 'P0002' : 'storage')
  }
  return { url: signed.data.signedUrl, expiresIn }
}

export async function deleteDocument(
  client: DocumentClient,
  storage: DocumentClient,
  clinicId: string,
  id: string,
) {
  const { data: path, error } = await client
    .rpc('request_document_deletion', {
      target_clinic: clinicId,
      target_document: id,
    })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (error) documentError(error.code)
  return { removed: await removeDocumentObject(storage, id, path) }
}

export async function retryDocument(client: DocumentClient, clinicId: string, id: string) {
  const { error } = await client
    .rpc('retry_document_job', {
      target_clinic: clinicId,
      target_document: id,
    })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
  if (error) documentError(error.code)
  return { id }
}
