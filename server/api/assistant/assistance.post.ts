import { clinicQuerySchema } from '~/shared/appointment.schema'
import { staffOperationError } from '~/server/services/staff-operations.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, clinicQuerySchema, ['patient'])
  const { error } = await client
    .rpc('request_clinic_assistance', { target_clinic: input.clinicId })
    .abortSignal(AbortSignal.timeout(8_000))
  if (error) staffOperationError(error)
  return { requested: true }
})
