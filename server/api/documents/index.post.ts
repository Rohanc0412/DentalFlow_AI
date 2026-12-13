import { documentClinicSchema } from '~/shared/document.schema'
import { uploadDocument } from '~/server/services/document.service'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const { clinicId } = parseDocumentInput(getQuery(event), documentClinicSchema)
  const { user } = await requireDocumentRole(event, clinicId, ['patient'])
  if (!documentUploadsEnabled(event)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Document uploads are disabled for this demo.',
    })
  }
  return withDocumentUpload(async () => {
    const { header, bytes } = await readDocumentUpload(event)
    const result = await uploadDocument(
      requireDocumentStorage(event),
      clinicId,
      user.id,
      header,
      bytes,
    )
    setResponseStatus(event, result.alreadyUploaded ? 200 : 201)
    return { id: result.id }
  })
})
