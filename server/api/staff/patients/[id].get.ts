import { getClinicPatient } from '~/server/services/staff-patient.service'
import { patientDetailSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const id = schedulingId(event)
  const { clinicId, page, panel } = schedulingQuery(event, patientDetailSchema)
  const { client, user } = await requireSchedulingRole(event, clinicId, SCHEDULING_STAFF)
  return getClinicPatient(client, clinicId, id, panel, page, user.id)
})
