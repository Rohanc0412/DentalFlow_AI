import { availabilityChangeSchema } from '~/shared/appointment.schema'
import { changeProviderAvailability } from '~/server/services/availability.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, availabilityChangeSchema, SCHEDULING_STAFF)
  return changeProviderAvailability(client, input)
})
