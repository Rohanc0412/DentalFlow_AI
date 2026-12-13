import { documentClinicSchema } from '~/shared/document.schema'
import { getDocumentExtraction } from '~/server/services/extraction-review.service'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const id = documentId(event)
  const { clinicId } = parseDocumentInput(getQuery(event), documentClinicSchema)
  const { client } = await requireDocumentRole(event, clinicId, ['staff', 'admin'])
  return getDocumentExtraction(client, clinicId, id)
})
