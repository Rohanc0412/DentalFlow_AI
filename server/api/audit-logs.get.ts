import { listAuditActivity } from '~/server/services/staff-operations.service'
import { auditQuerySchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const { clinicId, page, action } = schedulingQuery(event, auditQuerySchema)
  const { client } = await requireSchedulingRole(event, clinicId, ['admin'])
  return listAuditActivity(client, clinicId, page, action)
})
