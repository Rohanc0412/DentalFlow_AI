import { intakeReviewSchema } from '~/shared/intake.schema'
import { reviewIntake } from '~/server/services/intake.service'

export default defineEventHandler(async (event) => {
  const id = intakeId(event)
  const { client, input } = await intakeWrite(event, intakeReviewSchema, SCHEDULING_STAFF)
  return reviewIntake(client, id, input)
})
