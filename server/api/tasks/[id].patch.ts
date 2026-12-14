import { saveTask } from '~/server/services/staff-operations.service'
import { updateTaskSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const id = schedulingId(event)
  const { client, input } = await schedulingWrite(event, updateTaskSchema, SCHEDULING_STAFF)
  return saveTask(client, input, id)
})
