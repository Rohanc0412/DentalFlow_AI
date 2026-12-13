import { listAppointments } from '~/server/services/appointment.service'
import { getAnalytics } from '~/server/services/staff-operations.service'
import { dashboardQuerySchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const { clinicId, page } = schedulingQuery(event, dashboardQuerySchema)
  const { client } = await requireSchedulingRole(event, clinicId, SCHEDULING_STAFF)
  await enforceApiRateLimit(event, client, 'analytics')
  const overview = await getAnalytics(client, 'overview', { clinicId, preset: 'today' })
  const schedule = await listAppointments(
    client,
    { clinicId, page, startDate: overview.startDay, days: 1 },
    true,
  )
  return { overview, schedule }
})
