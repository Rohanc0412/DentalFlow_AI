import { documentClinicSchema } from '~/shared/document.schema'
import { retryDocument } from '~/server/services/document.service'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const id = documentId(event)
  const { clinicId } = await readAuthBody(event, documentClinicSchema)
  const { client } = await requireDocumentRole(event, clinicId, ['staff', 'admin'])
  await enforceApiRateLimit(event, client, 'document_retry')
  return retryDocument(client, clinicId, id)
})
