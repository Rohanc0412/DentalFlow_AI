import { availabilityQuerySchema } from '~/shared/appointment.schema'
import { listProviderAvailability } from '~/server/services/availability.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, availabilityQuerySchema)
  const { client } = await requireSchedulingRole(event, input.clinicId, SCHEDULING_STAFF)
  return listProviderAvailability(client, input.clinicId, input.providerId, input.page)
})
