import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~/types/database.types'
import type { z } from 'zod'
import type { reviewExtractionSchema } from '../../supabase/functions/_shared/intake-extraction.schema'

type Client = SupabaseClient<Database>

export async function getDocumentExtraction(client: Client, clinicId: string, id: string) {
  const { data: extraction, error } = await client
    .from('ai_extractions')
    .select(
      'id, original_result, verified_correction, provider, model, prompt_version, schema_version, review_status, revision, validation_flags, processing_ms, input_tokens, output_tokens, estimated_cost_micro_usd, used_fallback, created_at',
    )
    .eq('clinic_id', clinicId)
    .eq('document_id', id)
    .maybeSingle()
  if (error)
    throw createError({ statusCode: 503, statusMessage: 'Extraction review is unavailable.' })
  if (!extraction)
    throw createError({ statusCode: 404, statusMessage: 'No extraction is available.' })
  const history = await client
    .from('extraction_reviews')
    .select('revision, reviewer_id, notes, decision, created_at')
    .eq('clinic_id', clinicId)
    .eq('extraction_id', extraction.id)
    .order('revision', { ascending: false })
  if (history.error)
    throw createError({ statusCode: 503, statusMessage: 'Review history is unavailable.' })
  return { extraction, history: history.data }
}

export async function saveDocumentExtractionReview(
  client: Client,
  id: string,
  reviewer: string,
  review: z.output<typeof reviewExtractionSchema>,
) {
  const { error } = await client.rpc('review_document_extraction', {
    target_clinic: review.clinicId,
    target_document: id,
    reviewer,
    expected_revision: review.revision,
    action: review.decision,
    correction: review.correction,
    review_notes: review.notes,
  })
  if (!error) return { saved: true }
  switch (error.code) {
    case '42501':
      throw createError({ statusCode: 403, statusMessage: 'Review access denied.' })
    case 'P0002':
      throw createError({ statusCode: 404, statusMessage: 'No extraction is available.' })
    case '23505':
      throw createError({
        statusCode: 409,
        statusMessage: 'This review changed. Refresh before continuing.',
      })
    case '22023':
      throw createError({ statusCode: 400, statusMessage: 'Check the review details.' })
    default:
      throw createError({ statusCode: 503, statusMessage: 'The review could not be saved.' })
  }
}
