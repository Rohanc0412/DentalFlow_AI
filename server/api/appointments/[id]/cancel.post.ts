import { clinicQuerySchema } from '~/shared/appointment.schema'
import { changeAppointment } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, clinicQuerySchema)
  return changeAppointment(client, input.clinicId, schedulingId(event), { action: 'cancel' })
})
