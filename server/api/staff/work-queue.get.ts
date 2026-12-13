import { listTasks } from '~/server/services/staff-operations.service'
import { taskListSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, taskListSchema)
  const { client, user } = await requireSchedulingRole(event, input.clinicId, SCHEDULING_STAFF)
  return listTasks(client, { ...input, status: 'active' }, user.id)
})
