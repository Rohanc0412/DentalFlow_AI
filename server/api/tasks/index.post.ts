import { saveTask } from '~/server/services/staff-operations.service'
import { createTaskSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, createTaskSchema, SCHEDULING_STAFF)
  const task = await saveTask(client, input)
  setResponseStatus(event, 201)
  return task
})
