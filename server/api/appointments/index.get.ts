import { appointmentQuerySchema } from '~/shared/appointment.schema'
import { listAppointments } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, appointmentQuerySchema)
  const { client, membership } = await requireSchedulingRole(event, input.clinicId)
  return listAppointments(client, input, membership.role === 'patient')
})
