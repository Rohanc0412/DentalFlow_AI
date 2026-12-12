import { serviceChangeSchema } from '~/shared/appointment.schema'
import { saveSchedulingService } from '~/server/services/availability.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, serviceChangeSchema, SCHEDULING_STAFF)
  return saveSchedulingService(client, input)
})
