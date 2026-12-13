import { documentDownloadSchema } from '~/shared/document.schema'
import { signDocument } from '~/server/services/document.service'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  const id = documentId(event)
  const { clinicId, disposition } = parseDocumentInput(getQuery(event), documentDownloadSchema)
  const { client } = await requireDocumentRole(event, clinicId)
  return signDocument(
    client,
    requireDocumentStorage(event),
    clinicId,
    id,
    documentLinkLifetime(event),
    disposition,
  )
})
