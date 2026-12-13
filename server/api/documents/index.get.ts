import { documentListSchema } from '~/shared/document.schema'
import { listDocuments } from '~/server/services/document.service'

export default defineEventHandler(async (event) => {
  const input = parseDocumentInput(getQuery(event), documentListSchema)
  const { client, membership } = await requireDocumentRole(event, input.clinicId)
  return {
    ...(await listDocuments(client, input, membership.role !== 'patient')),
    uploadEnabled: membership.role === 'patient' && documentUploadsEnabled(event),
  }
})
