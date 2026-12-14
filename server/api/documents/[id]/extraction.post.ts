import { reviewExtractionSchema } from '../../../../supabase/functions/_shared/intake-extraction.schema'
import { saveDocumentExtractionReview } from '~/server/services/extraction-review.service'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const id = documentId(event)
  const review = await readAuthBody(event, reviewExtractionSchema, 96 * 1024)
  const { user } = await requireDocumentRole(event, review.clinicId, ['staff', 'admin'])
  return saveDocumentExtractionReview(requireDocumentStorage(event), id, user.id, review)
})
