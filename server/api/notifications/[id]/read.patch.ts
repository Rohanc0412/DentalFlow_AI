import { readNotifications } from '~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  const id = notificationId(event)
  const { client, clinicId } = await writeNotificationRequest(event)
  return readNotifications(client, clinicId, id)
})
