import { z } from 'zod'

const paramsSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid() })

export default defineEventHandler(async (event) => {
  const params = paramsSchema.safeParse(getRouterParams(event))
  if (!params.success) throw createError({ statusCode: 404, statusMessage: 'Patient unavailable.' })
  const { clinicId, patientId } = params.data
  const { client, user, membership } = await requireClinicRole(event, clinicId)
  const records = client
    .from('patients')
    .select('id, name')
    .eq('clinic_id', clinicId)
    .eq('id', patientId)
  const { data, error } = await (
    membership.role === 'patient' ? records.eq('user_id', user.id) : records
  ).maybeSingle()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Patient record is unavailable.' })
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Patient unavailable.' })
  return data
})
