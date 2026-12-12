import { rescheduleSchema } from '~/shared/appointment.schema'
import { changeAppointment } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, rescheduleSchema)
  return changeAppointment(client, input.clinicId, schedulingId(event), {
    action: 'reschedule',
    startsAt: input.startsAt,
  })
})
