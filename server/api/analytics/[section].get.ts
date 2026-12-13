import { getAnalytics } from '~/server/services/staff-operations.service'
import { analyticsQuerySchema, analyticsSectionSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const section = analyticsSectionSchema.safeParse(getRouterParam(event, 'section'))
  if (!section.success)
    throw createError({ statusCode: 404, statusMessage: 'Analytics section unavailable.' })
  const input = schedulingQuery(event, analyticsQuerySchema)
  const { client } = await requireSchedulingRole(event, input.clinicId, SCHEDULING_STAFF)
  await enforceApiRateLimit(event, client, 'analytics')
  return getAnalytics(client, section.data, input)
})
