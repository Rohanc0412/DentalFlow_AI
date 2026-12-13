import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~/types/database.types'

export const PATIENT_DOCUMENT_BUCKET = 'patient-documents'
const STORAGE_TIMEOUT_MS = 12_000

export function documentStorageClient(url: string, secret: string) {
  return createClient<Database>(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(STORAGE_TIMEOUT_MS)
        const signal = init?.signal ? AbortSignal.any([timeout, init.signal]) : timeout
        return fetch(input, { ...init, signal })
      },
    },
  })
}

export async function removeDocumentObject(
  client: SupabaseClient<Database>,
  documentId: string,
  path: string,
) {
  const { error } = await client.storage.from(PATIENT_DOCUMENT_BUCKET).remove([path])
  if (error) return false
  const purge = await client.rpc('purge_deleted_document', { target_document: documentId })
  return !purge.error
}
