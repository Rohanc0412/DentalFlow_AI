import { z } from 'zod'
import { invitationSchema } from '~/shared/auth.schema'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const clinicId = z.uuid().safeParse(getRouterParam(event, 'clinicId'))
  if (!clinicId.success)
    throw createError({ statusCode: 404, statusMessage: 'Clinic unavailable.' })
  const { client } = await requireClinicRole(event, clinicId.data, ['admin'])
  const request = await readAuthBody(event, invitationSchema)
  const { data, error } = await client.rpc('issue_clinic_invitation', {
    target_clinic: clinicId.data,
    recipient_email: request.email,
    invited_role: request.role,
  })
  if (error)
    throw createError({
      statusCode: error.code === '42501' ? 403 : 400,
      statusMessage: 'The invitation could not be created.',
    })
  return { invitationId: data }
})
