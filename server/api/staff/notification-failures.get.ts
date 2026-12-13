import {
  staffOperationError,
  staffPage,
  STAFF_TIMEOUT_MS,
} from '~/server/services/staff-operations.service'
import { notificationFailuresSchema } from '~/shared/staff-operations.schema'

export default defineEventHandler(async (event) => {
  const { clinicId, page, jobId } = schedulingQuery(event, notificationFailuresSchema)
  const { client } = await requireSchedulingRole(event, clinicId, SCHEDULING_STAFF)
  const { data, error } = await client
    .rpc('list_staff_notification_failures', {
      target_clinic: clinicId,
      page_number: page,
      target_job: jobId,
    })
    .abortSignal(AbortSignal.timeout(STAFF_TIMEOUT_MS))
  if (error) staffOperationError(error)
  return staffPage(data)
})
