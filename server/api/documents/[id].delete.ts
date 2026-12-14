import { documentClinicSchema } from '~/shared/document.schema'
import { deleteDocument } from '~/server/services/document.service'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const id = documentId(event)
  const { clinicId } = parseDocumentInput(getQuery(event), documentClinicSchema)
  const { client } = await requireDocumentRole(event, clinicId, ['patient'])
  const result = await deleteDocument(client, requireDocumentStorage(event), clinicId, id)
  setResponseStatus(event, result.removed ? 200 : 202)
  return result
})
