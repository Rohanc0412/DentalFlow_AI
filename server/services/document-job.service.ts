import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database.types'
import { PATIENT_DOCUMENT_BUCKET, removeDocumentObject } from './document-storage.service.ts'

export type MockDocumentOutcome = 'success' | 'temporary' | 'permanent' | 'crash'

export async function processMockDocument(
  client: SupabaseClient<Database>,
  options: {
    outcome: MockDocumentOutcome
    leaseSeconds: number
    retrySeconds: number
    documentId?: string
  },
) {
  const { data: jobs, error } = await client.rpc('claim_document_job', {
    lease_seconds: options.leaseSeconds,
    target_document: options.documentId,
  })
  if (error) throw new Error('Could not claim a document job.')
  const job = jobs[0]
  if (!job) return 'idle'
  if (options.outcome === 'crash') return 'lease_left_active'

  // The mock verifies existence only. It never reads or extracts document contents.
  const object = await client.storage.from(PATIENT_DOCUMENT_BUCKET).info(job.object_path)
  const status = object.error && 'statusCode' in object.error ? object.error.statusCode : undefined
  const outcome = object.error
    ? status === '404' || status === 'NoSuchKey'
      ? 'permanent'
      : 'temporary'
    : options.outcome
  const result = await client.rpc('finish_document_job', {
    target_job: job.job_id,
    claim_attempt: job.attempt,
    outcome,
    base_retry_seconds: options.retrySeconds,
  })
  if (result.error) throw new Error('Could not settle the document job.')
  return result.data ? outcome : 'lease_lost'
}

export async function recoverDocumentObjects(
  client: SupabaseClient<Database>,
  documentId?: string,
) {
  const { data, error } = await client.rpc('document_cleanup_batch', {
    target_document: documentId,
  })
  if (error) throw new Error('Could not load the document recovery batch.')
  let removed = 0
  for (const row of data) {
    if (await removeDocumentObject(client, row.document_id, row.object_path)) removed++
  }
  return { removed, pending: data.length - removed }
}
