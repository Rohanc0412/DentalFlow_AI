import { clinicQuerySchema } from '~/shared/appointment.schema'
import { clinicTimezone } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const { clinicId } = schedulingQuery(event, clinicQuerySchema)
  const { client } = await requireSchedulingRole(event, clinicId)
  return { timezone: await clinicTimezone(client, clinicId) }
})
