import { documentClinicSchema } from '~/shared/document.schema'
import { getDocument } from '~/server/services/document.service'

export default defineEventHandler(async (event) => {
  const id = documentId(event)
  const { clinicId } = parseDocumentInput(getQuery(event), documentClinicSchema)
  const { client, membership } = await requireDocumentRole(event, clinicId)
  return getDocument(client, clinicId, id, membership.role !== 'patient')
})
