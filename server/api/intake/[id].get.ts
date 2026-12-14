import { intakeClinicSchema } from '~/shared/intake.schema'
import { getIntake } from '~/server/services/intake.service'

export default defineEventHandler(async (event) => {
  const id = intakeId(event)
  const { clinicId } = parseIntakeQuery(getQuery(event), intakeClinicSchema)
  const { client, membership } = await requireSchedulingRole(event, clinicId)
  return getIntake(client, clinicId, id, membership.role !== 'patient')
})
