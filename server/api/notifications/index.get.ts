import { listNotifications } from '~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  const { client, clinicId } = await readNotificationRequest(event)
  return listNotifications(client, clinicId)
})
