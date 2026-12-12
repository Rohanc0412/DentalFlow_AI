import { statusChangeSchema } from '~/shared/appointment.schema'
import { changeAppointment } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, statusChangeSchema, SCHEDULING_STAFF)
  return changeAppointment(client, input.clinicId, schedulingId(event), {
    action: 'status',
    status: input.status,
  })
})
