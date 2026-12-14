import { clinicQuerySchema } from '~/shared/appointment.schema'
import { listSchedulingServices } from '~/server/services/availability.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, clinicQuerySchema)
  const { client, membership } = await requireSchedulingRole(event, input.clinicId)
  return listSchedulingServices(client, input.clinicId, membership.role !== 'patient')
})
