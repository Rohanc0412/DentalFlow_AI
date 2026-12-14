import { clinicQuerySchema } from '~/shared/appointment.schema'
import { getAppointment } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, clinicQuerySchema)
  const { client } = await requireSchedulingRole(event, input.clinicId)
  return getAppointment(client, input.clinicId, schedulingId(event))
})
