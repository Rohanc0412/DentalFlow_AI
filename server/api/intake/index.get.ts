import { intakeListSchema } from '~/shared/intake.schema'
import { listIntake } from '~/server/services/intake.service'

export default defineEventHandler(async (event) => {
  const input = parseIntakeQuery(getQuery(event), intakeListSchema)
  const { client } = await requireSchedulingRole(event, input.clinicId)
  return listIntake(client, input)
})
