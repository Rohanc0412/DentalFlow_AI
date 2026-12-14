import { createEventStream } from 'h3'
import { operationsRealtimeSchema } from '~/shared/staff-operations.schema'

const STREAM_LIFETIME_MS = 20_000

export default defineEventHandler(async (event) => {
  const { clinicId, scope } = schedulingQuery(event, operationsRealtimeSchema)
  const { client, user, membership } = await requireSchedulingRole(
    event,
    clinicId,
    scope === 'operations' ? SCHEDULING_STAFF : undefined,
  )
  const { data, error } = await client.auth.getSession()
  if (error || !data.session) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to continue.' })
  }

  const topic =
    scope === 'operations'
      ? `operations:staff:${clinicId}`
      : membership.role === 'patient'
        ? `appointments:patient:${clinicId}:${user.id}`
        : `appointments:staff:${clinicId}`

  // The bearer stays on the server. RLS authorizes each new Realtime join and Nitro relays signals.
  await client.realtime.setAuth(data.session.access_token)
  const stream = createEventStream(event)
  const channel = client.channel(topic, { config: { private: true } })
  let closed = false

  async function end(renew: boolean) {
    if (closed) return
    closed = true
    clearTimeout(expiry)
    if (renew) await stream.push({ event: 'renew', data: '{}' }).catch(() => undefined)
    client.realtime.disconnect()
    await stream.close()
  }

  const expiry = setTimeout(() => void end(true), STREAM_LIFETIME_MS)
  stream.onClosed(() => void end(false))
  channel
    .on('broadcast', { event: 'changed' }, () => {
      if (!closed) void stream.push({ event: 'changed', data: '{}' }).catch(() => end(false))
    })
    .subscribe((status) => {
      if (closed) return
      if (status === 'SUBSCRIBED') {
        void stream.push({ event: 'ready', data: '{}' }).catch(() => end(false))
      } else {
        void end(false)
      }
    }, 5_000)
  return stream.send()
})
