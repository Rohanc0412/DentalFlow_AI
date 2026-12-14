import type { SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { Database } from '~/types/database.types'

type Client = SupabaseClient<Database>

const DOCUMENT_FIELDS =
  'id, title, category, content, version, updated_at, published, archived, ingestion_status, chunk_count'

export function knowledgeError(code: string): never {
  const statusCode = { '42501': 403, P0002: 404, '40001': 409, '22023': 400 }[code] ?? 503
  const message = {
    400: 'Check the knowledge document.',
    403: 'Knowledge access denied.',
    404: 'Knowledge document not found.',
    409: 'The document changed or needs successful ingestion before publication. Refresh and try again.',
    503: 'Knowledge management is temporarily unavailable.',
  }[statusCode]
  throw createError({ statusCode, statusMessage: message })
}

export async function knowledgeDocuments(client: Client, clinicId: string) {
  const { data, error } = await client
    .from('knowledge_documents')
    .select(DOCUMENT_FIELDS)
    .eq('clinic_id', clinicId)
    .order('title')
    .order('id')
    .limit(100)
  if (error) knowledgeError(error.code)
  return data
}

export async function knowledgeDocument(client: Client, clinicId: string, id: string) {
  const { data, error } = await client
    .from('knowledge_documents')
    .select(DOCUMENT_FIELDS)
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .maybeSingle()
  if (error) knowledgeError(error.code)
  if (!data) knowledgeError('P0002')
  return data
}

type DocumentInput = {
  clinicId: string
  version?: number
  title?: string
  category?: string
  content?: string
}

export async function manageKnowledgeDocument(
  client: Client,
  action: string,
  input: DocumentInput,
  id = '00000000-0000-4000-8000-000000000000',
) {
  const result = await client.rpc('manage_knowledge_document', {
    clinic: input.clinicId,
    action,
    document: id,
    expected_version: input.version ?? 1,
    new_title: input.title ?? '',
    new_category: input.category ?? '',
    new_content: input.content ?? '',
  })
  if (result.error) knowledgeError(result.error.code)
  return { id: result.data }
}

export async function ingestKnowledgeDocument(
  event: H3Event,
  clinicId: string,
  actor: string,
  document: string,
  version: number,
) {
  const runtime = useRuntimeConfig(event)
  if (runtime.knowledgeWorkerSecret.length < 32) knowledgeError('configuration')
  const endpoint = new URL('/functions/v1/generate-embedding', runtime.public.supabase.url)
  const body = JSON.stringify({ clinic: clinicId, document, actor, expected_version: version })
  const result = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(28_000),
    headers: {
      'Content-Type': 'application/json',
      'x-knowledge-worker-secret': runtime.knowledgeWorkerSecret,
    },
    body,
  }).catch(() => null)
  if (result?.ok) return { id: document }
  if (result?.status === 429)
    throw createError({
      statusCode: 429,
      statusMessage: 'Ingestion quota reached. Try again later.',
    })
  knowledgeError({ 403: '42501', 404: 'P0002', 409: '40001' }[result?.status ?? 0] ?? 'worker')
}

export async function readKnowledgeCitation(
  client: Client,
  clinicId: string,
  id: string,
  version: number,
) {
  const result = await client
    .from('knowledge_chunks')
    .select(
      'id, document_id, document_version, text, section_metadata, knowledge_documents!inner(title)',
    )
    .eq('clinic_id', clinicId)
    .eq('id', id)
    .eq('document_version', version)
    .maybeSingle()
  if (result.error) knowledgeError(result.error.code)
  if (!result.data) knowledgeError('P0002')
  return {
    id: result.data.id,
    title: result.data.knowledge_documents.title,
    version: result.data.document_version,
    text: result.data.text,
  }
}
