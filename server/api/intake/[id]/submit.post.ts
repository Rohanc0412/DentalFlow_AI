import { intakeSubmitSchema } from '~/shared/intake.schema'
import { updateIntake } from '~/server/services/intake.service'

export default defineEventHandler(async (event) => {
  const id = intakeId(event)
  const { client, input } = await intakeWrite(event, intakeSubmitSchema, ['patient'])
  return updateIntake(client, id, input)
})
