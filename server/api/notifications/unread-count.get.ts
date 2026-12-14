import { getUnreadNotifications } from '~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  const { client, clinicId } = await readNotificationRequest(event)
  return getUnreadNotifications(client, clinicId)
})
