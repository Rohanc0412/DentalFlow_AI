import { getTask } from '~/server/services/staff-operations.service'
import { clinicQuerySchema } from '~/shared/appointment.schema'

export default defineEventHandler(async (event) => {
  const id = schedulingId(event)
  const { clinicId } = schedulingQuery(event, clinicQuerySchema)
  const { client } = await requireSchedulingRole(event, clinicId, SCHEDULING_STAFF)
  return getTask(client, clinicId, id)
})
