import { slotQuerySchema } from '~/shared/appointment.schema'
import { getAvailableSlots } from '~/server/services/availability.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, slotQuerySchema)
  const { client } = await requireSchedulingRole(event, input.clinicId)
  return getAvailableSlots(client, input)
})
