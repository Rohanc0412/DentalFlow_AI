import { patientSearchSchema } from '~/shared/appointment.schema'
import { searchSchedulingPatients } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const input = schedulingQuery(event, patientSearchSchema)
  const { client } = await requireSchedulingRole(event, input.clinicId, SCHEDULING_STAFF)
  return searchSchedulingPatients(client, input.clinicId, input.search)
})
