import { acceptInvitationSchema } from '~/shared/auth.schema'

export default defineEventHandler(async (event) => {
  checkAuthWriteOrigin(event)
  const { client } = await requireSession(event)
  const { invitationId } = await readAuthBody(event, acceptInvitationSchema)
  const { data, error } = await client.rpc('accept_clinic_invitation', {
    invitation_id: invitationId,
  })
  if (error)
    throw createError({
      statusCode: error.code === '42501' ? 403 : 503,
      statusMessage: 'This invitation is unavailable for your account.',
    })
  return { clinicId: data }
})
