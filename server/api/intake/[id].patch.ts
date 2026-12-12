import { intakeSaveSchema } from '~/shared/intake.schema'
import { updateIntake } from '~/server/services/intake.service'

export default defineEventHandler(async (event) => {
  const id = intakeId(event)
  const { client, input } = await intakeWrite(event, intakeSaveSchema, ['patient'])
  return updateIntake(client, id, input)
})
