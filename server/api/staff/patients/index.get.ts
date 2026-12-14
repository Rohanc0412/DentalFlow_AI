import { listClinicPatients } from '~/server/services/staff-patient.service'
import { patientListSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const { clinicId, page, search } = schedulingQuery(event, patientListSchema)
  const { client } = await requireSchedulingRole(event, clinicId, SCHEDULING_STAFF)
  return listClinicPatients(client, clinicId, page, search)
})
