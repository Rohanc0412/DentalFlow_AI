import { intakeCreateSchema } from '~/shared/intake.schema'
import { createIntake } from '~/server/services/intake.service'

export default defineEventHandler(async (event) => {
  const { client, input, user } = await intakeWrite(event, intakeCreateSchema, ['patient'])
  return createIntake(client, user, input)
})
