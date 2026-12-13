import type { H3Event } from 'h3'
import { notificationClinicSchema, notificationIdSchema } from '~/shared/notification.schema'

export async function readNotificationRequest(event: H3Event) {
  const query = notificationClinicSchema.safeParse(getQuery(event))
  if (!query.success) throw createError({ statusCode: 400, statusMessage: 'Check the clinic.' })
  const { clinicId } = query.data
  const session = await requireSchedulingRole(event, clinicId, ['patient'])
  return { ...session, clinicId }
}

export async function writeNotificationRequest(event: H3Event) {
  checkAuthWriteOrigin(event)
  const { clinicId } = await readAuthBody(event, notificationClinicSchema)
  const session = await requireSchedulingRole(event, clinicId, ['patient'])
  return { ...session, clinicId }
}

export function notificationId(event: H3Event) {
  const params = notificationIdSchema.safeParse(getRouterParams(event))
  if (!params.success) {
    throw createError({ statusCode: 400, statusMessage: 'Check the notification identifier.' })
  }
  return params.data.id
}
