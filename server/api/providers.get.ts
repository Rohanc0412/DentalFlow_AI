import { clinicQuerySchema } from '~/shared/appointment.schema'
import { listSchedulingProviders } from '~/server/services/availability.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, clinicQuerySchema)
  const { client } = await requireSchedulingRole(event, input.clinicId)
  return listSchedulingProviders(client, input.clinicId)
})
