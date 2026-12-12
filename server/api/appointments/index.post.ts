import { bookingSchema } from '~/shared/appointment.schema'
import { bookAppointment } from '~/server/services/appointment.service'

export default defineEventHandler(async (event) => {
  const { client, input } = await schedulingWrite(event, bookingSchema)
  const result = await bookAppointment(client, input)
  setResponseStatus(event, 201)
  return result
})
