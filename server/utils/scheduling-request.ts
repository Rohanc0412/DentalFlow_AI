import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { ClinicRole } from '~/shared/auth.schema'
import { appointmentIdSchema } from '~/shared/appointment.schema'

export const SCHEDULING_STAFF: ClinicRole[] = ['staff', 'admin']
const REQUESTS_PER_MINUTE = 180
const REQUEST_WINDOW_MS = 60_000
const MAX_TRACKED_SESSIONS = 4_000
const schedulingRequests = new Map<string, number>()
let windowEnd = 0

export async function requireSchedulingRole(
  event: H3Event,
  clinicId: string,
  roles?: ClinicRole[],
) {
  const session = await requireClinicRole(event, clinicId, roles)
  const now = Date.now()
  if (now >= windowEnd) {
    schedulingRequests.clear()
    windowEnd = now + REQUEST_WINDOW_MS
  }
  const count = schedulingRequests.get(session.user.id)
  if (
    (count ?? 0) >= REQUESTS_PER_MINUTE ||
    (count === undefined && schedulingRequests.size >= MAX_TRACKED_SESSIONS)
  ) {
    setResponseHeader(event, 'Retry-After', Math.ceil((windowEnd - now) / 1_000))
    throw createError({
      statusCode: 429,
      statusMessage: 'Too many scheduling requests. Try again shortly.',
    })
  }
  schedulingRequests.set(session.user.id, (count ?? 0) + 1)
  return session
}

function parseSchedulingInput<Output>(value: unknown, schema: z.ZodType<Output>) {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'Check the scheduling information.' })
  }
  return result.data
}

export function schedulingQuery<Output>(event: H3Event, schema: z.ZodType<Output>) {
  return parseSchedulingInput(getQuery(event), schema)
}

export function schedulingId(event: H3Event) {
  return parseSchedulingInput(getRouterParams(event), appointmentIdSchema).id
}

export async function schedulingWrite<Output extends { clinicId: string }>(
  event: H3Event,
  schema: z.ZodType<Output>,
  roles?: ClinicRole[],
) {
  checkAuthWriteOrigin(event)
  const input = await readAuthBody(event, schema)
  const session = await requireSchedulingRole(event, input.clinicId, roles)
  await enforceApiRateLimit(event, session.client, 'scheduling_write')
  return { ...session, input }
}
