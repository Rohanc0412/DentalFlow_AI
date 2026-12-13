import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~/types/database.types'

function unavailable() {
  return createError({ statusCode: 503, statusMessage: 'Notifications are unavailable.' })
}

type NotificationClient = SupabaseClient<Database>

export async function getUnreadNotifications(client: NotificationClient, clinicId: string) {
  const { count, error } = await client
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('clinic_id', clinicId)
    .is('read_at', null)
  if (error || count === null) throw unavailable()
  return { unread: count }
}

export async function listNotifications(client: NotificationClient, clinicId: string) {
  const [list, unread] = await Promise.all([
    client
      .from('notifications')
      .select('id, event_type, message, read_at, created_at')
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(30),
    getUnreadNotifications(client, clinicId),
  ])
  if (list.error) throw unavailable()
  return { items: list.data, ...unread }
}

export async function readNotifications(client: NotificationClient, clinicId: string, id?: string) {
  const { data, error } = await client.rpc('mark_patient_notifications_read', {
    target_clinic: clinicId,
    ...(id === undefined ? {} : { target_notification: id }),
  })
  if (error?.code === 'P0002') {
    throw createError({ statusCode: 404, statusMessage: 'Notification unavailable.' })
  }
  if (error?.code === '42501') {
    throw createError({ statusCode: 403, statusMessage: 'Clinic access denied.' })
  }
  if (error) throw unavailable()
  return { changed: data }
}
